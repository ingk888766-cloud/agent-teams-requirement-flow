// 完成票 → 待入库草稿 → 本人入库（审前不入库）——纯逻辑层（无 ctx、无 store 实例）。
//
// 边界（t199 票面 + SEDIMENT v1 §1/§3.1）：
//   * 作者身份只从 team.json 的 tasks[].assignee 推导，绝不接受调用方自报 ownerId/actorId；
//   * 只有 status=completed 的票可以出草稿与入库；support 席位（不在 11 主体目录里）不能成为记忆主体；
//   * 入库 = addEntry → requestReview，本模块不含 publish，也不允许把「草稿已生成」当成「已入神经元」；
//   * 六字段（触发场景/做法/证据/适用条件/反例/失效条件）落到 store 的
//     title+scene（触发场景）/ text（做法+反例）/ conditions（适用条件）/ exceptions（失效条件）/ sources（证据）。
import { readFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

export const EXPERIENCE_DRAFT_SCHEMA = 'zero-one-company/experience-draft-v1';
export const EXPERIENCE_INTAKE_SCHEMA = 'zero-one-company/experience-intake-v1';
export const SIX_FIELDS = Object.freeze(['trigger', 'approach', 'evidence', 'conditions', 'counterexample', 'expiry']);
/** 六字段的中文标签（回执与 UI 共用，避免两处漂移）。 */
export const FIELD_LABELS = Object.freeze({
  trigger: '触发场景',
  approach: '做法',
  evidence: '证据',
  conditions: '适用条件',
  counterexample: '反例',
  expiry: '失效条件',
  sourcePath: '证据文件路径',
  sourceQuote: '逐字引文',
});

const MAX_TEAM_BYTES = 32 * 1024 * 1024;
const MAX_SOURCE_BYTES = 8 * 1024 * 1024;
const OUTPUT_EXCERPT = 900;
const hashOf = (value) => createHash('sha256').update(value).digest('hex');
const fail = (code, message, status = 400) => Object.assign(new Error(message), { code, status });
const nonEmpty = (value) => typeof value === 'string' && value.trim().length > 0;
const clip = (value, maximum) => String(value ?? '').slice(0, maximum);

/** team.json 里只取这一张票需要的字段；output 要原文（预填做法），company 投影故意不带它。 */
export async function readTeamTask(teamFile, teamId, taskId) {
  const bytes = await readFile(teamFile);
  if (bytes.length > MAX_TEAM_BYTES) throw fail('TEAM_TOO_LARGE', 'team.json exceeds the bounded read size', 503);
  let team;
  try {
    team = JSON.parse(bytes.toString('utf8'));
  } catch {
    throw fail('TEAM_INVALID_JSON', 'team.json is not valid JSON', 503);
  }
  if (team.id !== teamId || !Array.isArray(team.tasks)) throw fail('TEAM_SCHEMA', 'team.json identity/schema mismatch', 503);
  const task = team.tasks.find((item) => item && item.id === taskId);
  if (!task) throw fail('TASK_NOT_FOUND', `task ${taskId} is not in ${teamId}`, 404);
  return {
    task: {
      id: task.id,
      subject: clip(task.subject, 400),
      status: task.status,
      assignee: typeof task.assignee === 'string' ? task.assignee : '',
      verdict: task.verdict ?? null,
      kind: task.kind ?? 'work',
      updatedAt: task.updatedAt ?? null,
      dependencies: Array.isArray(task.dependencies) ? task.dependencies : [],
      output: clip(task.output, 40000),
    },
    source: { file: teamFile, teamId, sha256: hashOf(bytes), bytes: bytes.length },
  };
}

/** 从票 output 里挑出看起来是证据路径的串，再逐个落到真实文件上（不存在的不预填）。 */
const PATH_TOKEN = /(?:[A-Za-z]:[\\/][^\s"'`()<>|，。；、]+|[A-Za-z0-9_.\-/\\]+\.(?:md|json|jsonl|mjs|cjs|js|ts|log|txt|csv|png|jpg|jpeg|html|yml|yaml))/gu;

export async function evidenceCandidates(output, bases) {
  const tokens = new Set();
  for (const match of String(output ?? '').matchAll(PATH_TOKEN)) {
    const raw = match[0].replace(/[.,;:)\]]+$/u, '');
    if (raw.length < 4) continue;
    tokens.add(raw);
    if (tokens.size >= 24) break;
  }
  const seen = new Set();
  const found = [];
  for (const token of tokens) {
    const attempts = path.isAbsolute(token) ? [token] : bases.filter(Boolean).map((base) => path.join(base, token));
    for (const attempt of attempts) {
      const resolved = path.resolve(attempt);
      if (seen.has(resolved)) continue;
      seen.add(resolved);
      let info;
      try {
        info = await stat(resolved);
      } catch {
        continue;
      }
      if (!info.isFile() || info.size > MAX_SOURCE_BYTES) continue;
      found.push({ given: token, resolved, bytes: info.size, basis: path.isAbsolute(token) ? 'absolute' : 'relative' });
      break;
    }
    if (found.length >= 6) break;
  }
  return found;
}

/** 建议引文：第一段「像一句话」的原文行；作者必须自己确认逐字（UI 标成建议，不自动当成已核）。 */
export async function quoteSuggestion(file, maximum = 160) {
  try {
    const info = await stat(file);
    if (!info.isFile() || info.size > MAX_SOURCE_BYTES) return null;
    const text = await readFile(file, 'utf8');
    for (const raw of text.split(/\r?\n/u)) {
      const line = raw.trim();
      if (line.length < 12 || line.length > maximum) continue;
      if (/^[#>*`|{}[\]]/u.test(line)) continue;
      if (/^\d+[.)、]/u.test(line)) continue;
      return line;
    }
    return null;
  } catch {
    return null;
  }
}

function approachExcerpt(output) {
  const text = String(output ?? '').trim();
  if (!text) return '';
  const withoutFences = text.replace(/```[\s\S]*?```/gu, ' ').replace(/\r/gu, '');
  const paragraphs = withoutFences
    .split(/\n{2,}/u)
    .map((part) => part.replace(/^\s*(?:[-*]|\d+[.)、])\s+/u, '').trim())
    .filter((part) => part.length >= 12 && !/^[|#]/u.test(part));
  const picked = (paragraphs.length ? paragraphs : [withoutFences.replace(/\s+/gu, ' ').trim()]).slice(0, 2).join('\n');
  return clip(picked, OUTPUT_EXCERPT);
}

/**
 * 生成待入库草稿。只读：不写 store、不改票、不改团队状态。
 * @returns {object} draft（含六字段骨架、证据候选、缺失项、节点映射公式）
 */
export async function buildExperienceDraft({ taskRecord, registry, evidenceRoots = [], pluginDirs = [], policy = null }) {
  const { task, source } = taskRecord;
  if (task.status !== 'completed') {
    throw fail('TASK_NOT_COMPLETED', `task ${task.id} is ${task.status}; only a completed ticket has an experience draft`, 409);
  }
  const ownerId = task.assignee;
  if (!nonEmpty(ownerId) || ownerId === 'captain') throw fail('OWNER_UNRESOLVED', `task ${task.id} has no member owner (assignee=${JSON.stringify(task.assignee)})`, 409);
  const owner = registry?.byId?.get(ownerId);
  if (!owner) throw fail('OWNER_NOT_SUBJECT', `${ownerId} is not one of the company memory subjects`, 409);
  if (owner.executionSupport === true) throw fail('OWNER_SUPPORT_SEAT', `${ownerId} is an execution support seat, not a memory subject`, 409);

  const bases = [...new Set([...evidenceRoots, ...pluginDirs].filter(Boolean))];
  const candidates = await evidenceCandidates(task.output, bases);
  const scene = Array.isArray(owner.scenes) && owner.scenes.length ? owner.scenes[0] : 'dispatch:memory';
  const domain = Array.isArray(owner.domain) && owner.domain.length ? owner.domain[0] : 'zero-one-company';
  const trigger = `${task.subject}（${task.id} · ${ownerId}）`;
  const approach = approachExcerpt(task.output);
  const firstCandidate = candidates[0] ?? null;
  const suggestion = firstCandidate ? await quoteSuggestion(firstCandidate.resolved) : null;

  const fields = {
    trigger,
    approach,
    evidence: candidates.map((item) => item.resolved).join('\n'),
    conditions: '',
    counterexample: '',
    expiry: '',
  };
  const prefilled = ['trigger', 'approach'].concat(candidates.length ? ['evidence'] : []);
  const missing = [];
  if (!fields.conditions) missing.push('conditions');
  if (!fields.counterexample) missing.push('counterexample');
  if (!fields.expiry) missing.push('expiry');
  if (!candidates.length) missing.push('sourcePath');
  missing.push('sourceQuote');

  const reviewers = Array.isArray(policy?.reviewers) ? policy.reviewers : [];
  const reviewerId = reviewers.find((item) => item !== ownerId) ?? null;

  return {
    schema: EXPERIENCE_DRAFT_SCHEMA,
    at: new Date().toISOString(),
    task: { id: task.id, subject: task.subject, status: task.status, assignee: task.assignee, verdict: task.verdict, updatedAt: task.updatedAt, kind: task.kind },
    teamSource: source,
    owner: { ownerId, displayName: owner.displayName ?? ownerId, source: 'team.json:tasks[].assignee' },
    fields,
    prefilled,
    entry: {
      title: clip(trigger, 200),
      domain,
      scene,
      text: approach,
      conditions: '',
      exceptions: '',
    },
    sources: candidates.length
      ? [{ sourceId: `ticket:${task.id}`, path: firstCandidate.resolved, quote: '' }]
      : [],
    evidenceCandidates: candidates,
    quoteSuggestion: suggestion && firstCandidate ? { path: firstCandidate.resolved, quote: suggestion } : null,
    reviewerId,
    missing,
    canIntake: false,
    blockedReason: missing.length
      ? `还缺：${missing.map((key) => FIELD_LABELS[key] ?? key).join('、')}`
      : null,
    mapping: experienceNodeRefs({ ownerId, scene, entryId: null }),
    notes: [
      '草稿不是入库：生成草稿不写 store；点「本人入库」才 addEntry→requestReview。',
      '做法/反例/适用条件/失效条件必须由作者改写，票面 output 只是预填素材。',
      '来源文件的 sha256 与引文位置由 store 现场重算，前端传什么不算数。',
    ],
  };
}

/** 节点映射：owner / card / entry 三层 → 现役神经元投影（service.snapshot）里的节点 id。 */
export function experienceNodeRefs({ ownerId, scene, entryId }) {
  return {
    owner: `member:${ownerId}`,
    card: `scene:${ownerId}:${scene}`,
    entry: entryId ? `memory:${entryId}` : null,
    formula: 'owner→member:<ownerId>；card→scene:<ownerId>:<scene>；entry→memory:<entryId>（service.snapshot 的 nodes[].id）',
    storeNode: entryId ? `exp:${hashOf(entryId).slice(0, 20)}` : null,
    storeNodeFormula: 'store.rebuildIndex 的 entry 节点：exp:<sha256(entryId).slice(0,20)>',
  };
}

/** 入库前的完整判定：缺失项一次列全，避免「点一下才知道缺什么」。 */
export function planExperienceIntake({ taskRecord, entry = {}, source = {}, registry, policy = null }) {
  const { task } = taskRecord;
  const missing = [];
  if (task.status !== 'completed') throw fail('TASK_NOT_COMPLETED', `task ${task.id} is ${task.status}; a draft ticket must be completed first`, 409);
  const ownerId = task.assignee;
  const owner = registry?.byId?.get(ownerId);
  if (!nonEmpty(ownerId) || ownerId === 'captain') throw fail('OWNER_UNRESOLVED', `task ${task.id} has no member owner`, 409);
  if (!owner) throw fail('OWNER_NOT_SUBJECT', `${ownerId} is not one of the company memory subjects`, 409);
  if (owner.executionSupport === true) throw fail('OWNER_SUPPORT_SEAT', `${ownerId} is an execution support seat`, 409);

  const title = String(entry.title ?? '').trim();
  const scene = String(entry.scene ?? '').trim();
  const domain = String(entry.domain ?? '').trim();
  const text = String(entry.text ?? '').trim();
  const conditions = String(entry.conditions ?? '').trim();
  const exceptions = String(entry.exceptions ?? '').trim();
  const counterexample = String(entry.counterexample ?? '').trim();
  if (title.length < 4) missing.push('trigger');
  if (!scene) missing.push('scene');
  if (!domain) missing.push('domain');
  if (text.length < 20) missing.push('approach');
  if (conditions.length < 4) missing.push('conditions');
  if (exceptions.length < 4) missing.push('expiry');
  const sourcePath = String(source.path ?? '').trim();
  const quote = String(source.quote ?? '').trim();
  if (sourcePath.length < 4) missing.push('sourcePath');
  if (quote.length < 8) missing.push('sourceQuote');
  if (missing.length) {
    return {
      ok: false,
      ownerId,
      missing,
      message: `入库被拒：还缺 ${missing.map((key) => FIELD_LABELS[key] ?? key).join('、')}`,
    };
  }
  const reviewers = Array.isArray(policy?.reviewers) ? policy.reviewers : [];
  const reviewerId = String(source.reviewerId ?? '').trim() || reviewers.find((item) => item !== ownerId) || null;
  if (!reviewerId) return { ok: false, ownerId, missing: ['reviewerId'], message: '入库被拒：没有可用的独立审阅人（禁自审）' };
  if (reviewerId === ownerId) return { ok: false, ownerId, missing: ['reviewerId'], message: '入库被拒：作者不得自审' };
  if (reviewers.length && !reviewers.includes(reviewerId)) return { ok: false, ownerId, missing: ['reviewerId'], message: `入库被拒：${reviewerId} 不在审阅白名单` };
  if (!registry?.byId?.has(reviewerId)) return { ok: false, ownerId, missing: ['reviewerId'], message: `入库被拒：${reviewerId} 不是已登记主体` };

  const composed = counterexample
    ? `${text}\n\n反例：${counterexample}`
    : text;
  const summary = clip(text.replace(/\s+/gu, ' '), 180);
  return {
    ok: true,
    ownerId,
    reviewerId,
    missing: [],
    summary,
    entry: {
      ownerId,
      kind: 'experience',
      title: clip(title, 200),
      domain,
      scene,
      text: clip(composed, 8000),
      conditions: clip(conditions, 2000),
      exceptions: clip(exceptions, 2000),
      sources: [{ sourceId: String(source.sourceId ?? `ticket:${task.id}`).slice(0, 80), path: sourcePath, quote }],
    },
    fields: { trigger: title, approach: text, evidence: sourcePath, conditions, counterexample, expiry: exceptions },
  };
}

/** 现役条目状态 → 票面要求的两种显示态（待审 / 已发布）与两个中间态，绝不混着显示。 */
export function classifyExperienceState(record) {
  if (!record || typeof record !== 'object') return 'unknown';
  if (record.published === true) return 'published';
  if (record.status === 'reviewed') return 'reviewed';
  if (Array.isArray(record.reviewReaders) && record.reviewReaders.length > 0) return 'pending-review';
  return 'draft';
}
