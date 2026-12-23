// 成员/岗位画像加载与派工上下文渲染（member-memory/persona v1）
// 设计边界：
// - 本模块只读 owners.json 与实际来源文件；不改任何人的记忆，不写 .agent-teams。
// - capabilities 一律 declared：引文可核，但不等于实测或独立验收。
// - 引文缺失、sha256 不符、跨来源引用都会让加载/校验失败，而不是降级通过。

import { createHash } from 'node:crypto';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import { loadKnowledge } from './knowledge.mjs';
import { loadScenePersonas, renderScenePersona, getScenePersona, listScenePersonas } from './scene-personas.mjs';

export const OWNERS_SCHEMA = 'member-memory/owners-v1';
export const POSITION_COUNT = 11;

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const fail = (message, code) => Object.assign(new Error(message), { code });

async function readSource(source) {
  if (!source || typeof source.path !== 'string' || typeof source.sha256 !== 'string') {
    throw fail('source 需要 path 与 sha256', 'PERSONA_SOURCE');
  }
  let bytes;
  try {
    bytes = await fs.readFile(source.path);
  } catch (error) {
    throw fail(`来源不可读：${source.path}（${error.code ?? error.message}）`, 'PERSONA_SOURCE_MISSING');
  }
  const actual = sha256(bytes);
  if (actual !== source.sha256) {
    throw fail(`来源 sha256 不符：${source.path} 期望 ${source.sha256} 实得 ${actual}`, 'PERSONA_SOURCE_STALE');
  }
  return { ...source, text: bytes.toString('utf8'), bytes: bytes.length };
}

// UTF16 code-unit 区间定位：与 memory/INTEGRATION.md 的 sourceRef [start,end) 约定一致。
function locate(text, quote) {
  const start = text.indexOf(quote);
  if (start < 0) return null;
  return { start, end: start + quote.length };
}

export async function loadOwners({ ownersFile, strictSources = true, knowledgeFile = path.join(path.dirname(ownersFile), 'knowledge.json'), scenePersonasFile, sourceBases = [] }) {
  if (typeof ownersFile !== 'string') throw fail('需要 ownersFile', 'PERSONA_INPUT');
  const raw = await fs.readFile(ownersFile, 'utf8');
  let doc;
  try {
    doc = JSON.parse(raw);
  } catch (error) {
    throw fail(`owners.json 不是合法 JSON：${error.message}`, 'PERSONA_PARSE');
  }
  if (doc.version !== OWNERS_SCHEMA) throw fail(`未知 owners 版本：${doc.version}`, 'PERSONA_SCHEMA');
  if (!Array.isArray(doc.owners) || !doc.owners.length) throw fail('owners 必须是非空数组', 'PERSONA_SCHEMA');

  const ids = new Set();
  const owners = [];
  const sourceCache = new Map();
  const warnings = [];

  for (const owner of doc.owners) {
    if (!owner || typeof owner.id !== 'string' || !/^[a-z0-9][a-z0-9-]{1,63}$/.test(owner.id)) {
      throw fail(`非法 owner id：${JSON.stringify(owner?.id)}`, 'PERSONA_SCHEMA');
    }
    if (ids.has(owner.id)) throw fail(`owner id 重复：${owner.id}`, 'PERSONA_SCHEMA');
    ids.add(owner.id);
    if (!['persona', 'position', 'lead'].includes(owner.kind)) throw fail(`未知 owner kind：${owner.kind}`, 'PERSONA_SCHEMA');
    if (!Array.isArray(owner.sources) || !owner.sources.length) throw fail(`${owner.id} 缺少 sources`, 'PERSONA_SOURCE');

    const sources = [];
    for (const ref of owner.sources) {
      const key = `${ref.sourceId}|${ref.path}|${ref.sha256}`;
      if (!sourceCache.has(key)) {
        try { sourceCache.set(key, await readSource(ref)); }
        catch(error) { if (strictSources) throw error; sourceCache.set(key,{...ref,text:'',bytes:0,status:'stale'}); warnings.push({ownerId:owner.id,code:error.code,path:ref.path}); }
      }
      const source = sourceCache.get(key);
      sources.push({ sourceId: source.sourceId, version: source.version ?? 'UNKNOWN', path: source.path, sha256: source.sha256, bytes: source.bytes, text: source.text });
    }

    const claim = (entry, field) => {
      if (!entry || typeof entry.id !== 'string' || typeof entry[field] !== 'string' || !entry[field].trim()) {
        throw fail(`${owner.id} 的 ${field} 条目缺 id 或文本`, 'PERSONA_SCHEMA');
      }
      if (typeof entry.quote !== 'string' || !entry.quote.trim()) {
        throw fail(`${owner.id}.${entry.id} 缺逐字引文`, 'PERSONA_UNCITED');
      }
      for (const source of sources) {
        const hit = locate(source.text, entry.quote);
        if (hit) {
          return { ...entry, sourceRef: { sourceId: source.sourceId, path: source.path, sha256: source.sha256, quote: entry.quote, start: hit.start, end: hit.end } };
        }
      }
      if (!strictSources) return { ...entry, sourceRef: null, sourceStatus: 'stale' };
      throw fail(`${owner.id}.${entry.id} 的引文不在其声明的来源里：${entry.quote.slice(0, 40)}…`, 'PERSONA_QUOTE_NOT_FOUND');
    };

    const capabilities = (owner.capabilities ?? []).map((entry) => {
      const verified = claim(entry, 'name');
      if (verified.status !== 'declared') {
        throw fail(`${owner.id}.${entry.id} 只能声明 declared；实测/验收状态属于能力账本并由非作者复核`, 'PERSONA_STATUS');
      }
      return verified;
    });
    const boundaries = (owner.boundaries ?? []).map((entry) => claim(entry, 'rule'));

    owners.push({
      id: owner.id,
      kind: owner.kind,
      aliases: owner.aliases ?? [],
      displayName: owner.displayName ?? owner.id,
      role: owner.role ?? 'UNKNOWN',
      layer: Array.isArray(owner.layer) ? owner.layer : [],
      domain: Array.isArray(owner.domain) ? owner.domain : [],
      scenes: Array.isArray(owner.scenes) ? owner.scenes : [],
      capabilities,
      boundaries,
      routing: {
        status: owner.routing?.status ?? 'declared',
        owns: owner.routing?.owns ?? [],
        handoffTo: owner.routing?.handoffTo ?? [],
        notFor: owner.routing?.notFor ?? [],
      },
      sources: sources.map(({ text, ...rest }) => rest),
    });
  }

  const knowledge = await loadKnowledge({ knowledgeFile, sourceBases });
  warnings.push(...knowledge.warnings);

  // 场景级人设（owner→domain→scene→persona）：默认读同目录 scene-personas.json。
  // 旧 vendored 副本没有该文件时只记 SCENE_PERSONA_MISSING 警告、不阻断加载；显式传入的文件出错一律抛出。
  let scenePersonas = null;
  const personaFile = scenePersonasFile ?? path.join(path.dirname(ownersFile), 'scene-personas.json');
  try {
    scenePersonas = await loadScenePersonas({
      file: personaFile,
      sourceBases,
      strictSources,
      registry: { byId: new Map(owners.map((owner) => [owner.id, owner])) },
    });
    warnings.push(...scenePersonas.warnings);
  } catch (error) {
    if (scenePersonasFile || error.code !== 'SCENE_PERSONA_MISSING') throw error;
    warnings.push({ code: 'SCENE_PERSONA_MISSING', file: personaFile });
  }
  const known = new Set(owners.map((owner) => owner.id));
  const usable = [];
  for (const card of knowledge.cards) {
    if (!known.has(card.ownerId)) {
      // 支持身份/未知来源的知识卡不允许变成第 12 个主体。
      warnings.push({ ownerId: card.ownerId, code: 'KNOWLEDGE_UNKNOWN_OWNER', title: card.title });
      continue;
    }
    usable.push(card);
  }
  for (const owner of owners) owner.knowledge = usable.filter(card => card.ownerId === owner.id);
  const positions = owners.filter((owner) => owner.kind === 'position');
  if (positions.length < POSITION_COUNT) {
    throw fail(`岗位数至少 ${POSITION_COUNT}，实际 ${positions.length}`, 'PERSONA_ROSTER');
  }
  if (!owners.some((owner) => owner.id === 'zero-one')) throw fail('缺少零壹 owner', 'PERSONA_ROSTER');

  return {
    schema: OWNERS_SCHEMA,
    warnings,
    teamId: doc.teamId ?? 'UNKNOWN',
    statement: doc.statement ?? '',
    roster: doc.roster ?? null,
    owners,
    byId: new Map(owners.flatMap(owner => [[owner.id, owner], ...(owner.aliases ?? []).map(alias => [alias, owner])])),
    positions: positions.map((owner) => owner.id),
    scenePersonas,
  };
}

export async function verifyOwners(registry) {
  const checks = [];
  for (const owner of registry.owners) {
    for (const source of owner.sources) {
      let bytes;
      try {
        bytes = await fs.readFile(source.path);
      } catch (error) {
        checks.push({ ownerId: owner.id, sourceId: source.sourceId, status: 'failed', problem: `不可读：${error.code ?? error.message}` });
        continue;
      }
      const actual = sha256(bytes);
      checks.push({
        ownerId: owner.id,
        sourceId: source.sourceId,
        status: actual === source.sha256 ? 'passed' : 'failed',
        problem: actual === source.sha256 ? null : `sha256 期望 ${source.sha256} 实得 ${actual}`,
      });
    }
    for (const entry of [...owner.capabilities, ...owner.boundaries]) {
      const ref = entry.sourceRef;
      if (!ref) { checks.push({ownerId:owner.id,claimId:entry.id,status:'failed',problem:'stale source'}); continue; }
      let bytes;
      try {
        bytes = await fs.readFile(ref.path);
      } catch (error) {
        checks.push({ ownerId: owner.id, claimId: entry.id, status: 'failed', problem: `不可读：${error.code ?? error.message}` });
        continue;
      }
      const text = bytes.toString('utf8');
      const slice = text.slice(ref.start, ref.end);
      checks.push({
        ownerId: owner.id,
        claimId: entry.id,
        status: slice === ref.quote && sha256(bytes) === ref.sha256 ? 'passed' : 'failed',
        problem: slice === ref.quote ? (sha256(bytes) === ref.sha256 ? null : '来源已变更，区间失效') : '引文与区间不符',
      });
    }
  }
  const failed = checks.filter((check) => check.status === 'failed');
  return { ok: failed.length === 0, checks, failures: failed };
}

// 任务路由：按场景/域/自由文本估算最适合承接的岗位。返回排序结果，不含"必定正确"的断言。
export function routeOwners(registry, { scene, domain, text = '', limit = 3 } = {}) {
  const rawTokens = String(text).toLowerCase().match(/[\p{Script=Han}]{2,}|[a-z0-9_]{2,}/gu) ?? [];
  const tokens = [...new Set(rawTokens.flatMap(token => /\p{Script=Han}/u.test(token) ? [token, ...Array.from({length: token.length - 1}, (_, i) => token.slice(i, i + 2))] : [token]))];
  const scored = [];
  for (const owner of registry.owners) {
    if (owner.kind === 'lead') continue;
    let score = 0;
    const reasons = [];
    if (scene && owner.scenes.includes(scene)) {
      score += 5;
      reasons.push(`场景命中 ${scene}`);
    }
    if (domain && owner.domain.some((item) => item.includes(domain))) {
      score += 4;
      reasons.push(`域命中 ${domain}`);
    }
    for (const token of tokens) {
      if (owner.domain.some((item) => item.toLowerCase().includes(token))) {
        score += 2;
        reasons.push(`域词 ${token}`);
      } else if (owner.capabilities.some((capability) => capability.name.toLowerCase().includes(token))) {
        score += 1;
        reasons.push(`能力词 ${token}`);
      }
    }
    if (score > 0) scored.push({ ownerId: owner.id, displayName: owner.displayName, score, reasons: [...new Set(reasons)].slice(0, 4) });
  }
  scored.sort((left, right) => right.score - left.score || left.ownerId.localeCompare(right.ownerId, 'en'));
  return scored.slice(0, Math.max(1, Math.min(Number(limit) || 3, registry.owners.length)));
}

const clip = (value, max) => (value.length <= max ? value : `${value.slice(0, max - 1)}…`);

// 场景级人设查询的便捷入口（G2-C10）：从 registry 取，不另开加载路径。
// 取不到时返回明确空结果（ok:false + reason），不抛错、也不回落成岗位级 role/capabilities。
export function getOwnerScenePersona(registry, { ownerId, scene } = {}) {
  if (!registry?.scenePersonas) return { ok: false, reason: 'SCENE_PERSONA_NOT_LOADED', ownerId: ownerId ?? null, scene: scene ?? null };
  return getScenePersona(registry.scenePersonas, { ownerId, scene, registry });
}

export function listOwnerScenePersonas(registry, { ownerId } = {}) {
  if (!registry?.scenePersonas) return [];
  return listScenePersonas(registry.scenePersonas, { ownerId, registry });
}

export function renderOwnerScenePersona(registry, { ownerId, scene, maxChars = 700 } = {}) {
  if (!registry?.scenePersonas) return '';
  return renderScenePersona(registry.scenePersonas, { ownerId, scene, registry, maxChars });
}

// 派工上下文：captain 把这段拼进任务派工即可让成员带上自己的专业知识与边界。
export function renderDispatchContext(registry, { ownerId, scene, memory = null, maxChars = 1600, scenePersona } = {}) {
  const owner = registry.byId.get(ownerId);
  if (!owner) throw fail(`未知 owner：${ownerId}`, 'PERSONA_UNKNOWN_OWNER');
  const lines = [];
  lines.push(`【成员上下文 · ${owner.displayName} ${owner.id}｜${owner.role}】`);
  if (scene && !owner.scenes.includes(scene)) lines.push(`⚠ 场景 ${scene} 不在本岗已声明场景内（${owner.scenes.join('、') || '未声明'}）：需要先确认归属或改派。`);
  const selectedKnowledge = (owner.knowledge ?? []).filter(card => card.scene === scene);
  for (const card of selectedKnowledge.slice(0, 3)) {
    lines.push(`项目专业知识（来源支持，非独立验收）：${card.title}：${card.text} [${card.source.path}@${card.source.sha256.slice(0, 12)}] 逐字证据：${JSON.stringify(card.source.quote)}`);
    if (card.check) lines.push(`本场景检查项：${card.check}`);
  }
  if (!selectedKnowledge.length) lines.push('本场景专业知识：未检得已核来源，不外推其它场景知识。');
  lines.push(`域：${owner.domain.join(' / ') || '未声明'}`);
  lines.push(`场景：${owner.scenes.join('、') || '未声明'}`);
  // 场景人设：默认自动取（有就加一行块），显式 scenePersona:false 可关闭，传字符串则用调用方给的内容。
  const personaBlock = scenePersona === false
    ? ''
    : (typeof scenePersona === 'string' && scenePersona.trim() ? scenePersona : renderOwnerScenePersona(registry, { ownerId: owner.id, scene }));
  if (personaBlock) lines.push(personaBlock);
  if (owner.capabilities.length) {
    lines.push(`能力（declared，仅为岗位定义，不是实测）：${owner.capabilities.map((item) => `${item.name}${item.sourceRef ? '' : '【来源stale，未核】'}`).join('；')}`);
  }
  if (owner.boundaries.length) lines.push(`边界：${owner.boundaries.map((item) => item.rule).join('；')}`);
  const routing = owner.routing;
  lines.push(`动线：自持 ${routing.owns.join('、') || '未声明'}；交付 ${routing.handoffTo.join('、') || '未声明'}；不做 ${routing.notFor.join('、') || '未声明'}`);
  if (memory) {
    lines.push(`私有记忆：${memory.privateCount} 条${memory.latest?.length ? `（最新：${memory.latest.map((item) => clip(item.title, 24)).join('；')}）` : ''}`);
    lines.push(`共享记忆：${memory.sharedReadableCount} 条可读（跨成员只读已发布摘要）`);
  }
  const sourceIds = [...new Set(owner.sources.map((source) => `${source.sourceId}@${source.sha256.slice(0, 8)}`))];
  lines.push(`来源：${sourceIds.join('、')}｜引文 ${[...owner.capabilities, ...owner.boundaries].filter(item => item.sourceRef).length} 条已核`);
  return clip(lines.join('\n'), maxChars);
}

// 供 W2 集成消费的成员投影（对齐 ARCHITECTURE.md §5.1 members[] 与 §7 三项非空判据）。
export function exportMembers(registry, { memoryStatus = {} } = {}) {
  return {
    schema: 'member-memory/members-v1',
    teamId: registry.teamId,
    generatedFrom: 'evolution/member-memory/owners.json',
    members: registry.owners.map((owner) => {
      const status = memoryStatus[owner.id] ?? {};
      return {
        name: owner.id,
        displayName: owner.displayName,
        kind: owner.kind,
        role: owner.role,
        domain: owner.domain.length ? owner.domain.join(' / ') : '未声明',
        scenarios: owner.scenes,
        memoryRefs: [
          `member-memory:${owner.id}`,
          ...(status.entryCount ? [`member-memory:${owner.id}/entries:${status.entryCount}`] : []),
        ],
        capabilitiesDeclared: owner.capabilities.map((item) => item.id),
        boundaries: owner.boundaries.map((item) => item.id),
      };
    }),
  };
}

export const SUBJECT_COUNT = 12;

// 人类管理视图：只给 11 个主体的岗位元数据 + 已审阅且已发布的摘要。
// - viewer.kind 必须是 'human-manager'：这是 Host 在已鉴权浏览器会话上给出的断言，不是模型自报身份。
// - 本函数不返回私有正文、条件、例外或逐字引文；agent 想读自己的记忆仍走 store.readEntry。
// - published 只接受 store.listPublished() 的输出（作者已批准发布的摘要投影）。
export function managementView(registry, { viewer, published = [], memoryStatus = {} } = {}) {
  if (!viewer || viewer.kind !== 'human-manager') {
    throw fail('管理视图只对已鉴权的人类管理者开放；agent 请走 store 读取路径，不能借本函数提权', 'PERSONA_MANAGEMENT_DENIED');
  }
  for (const record of published) {
    if (!record || typeof record.entryId !== 'string' || typeof record.publishedSummary !== 'string') {
      throw fail('published 必须是 store.listPublished() 的摘要投影（含 entryId 与 publishedSummary）', 'PERSONA_MANAGEMENT_INPUT');
    }
    if ('text' in record || 'conditions' in record || 'exceptions' in record) {
      throw fail('published 不得含私有正文/条件/例外：管理视图不展示未发布内容', 'PERSONA_MANAGEMENT_PRIVATE');
    }
  }
  const subjects = registry.owners.map((owner) => {
    const status = memoryStatus[owner.id] ?? {};
    const summaries = published.filter((record) => record.ownerId === owner.id);
    return {
      id: owner.id,
      displayName: owner.displayName,
      kind: owner.kind,
      role: owner.role,
      aliases: owner.aliases ?? [],
      domain: owner.domain,
      scenes: owner.scenes,
      capabilitiesDeclared: owner.capabilities.map((item) => item.id),
      boundaries: owner.boundaries.map((item) => item.id),
      knowledge: {
        scenes: [...new Set((owner.knowledge ?? []).map((card) => card.scene))],
        cards: (owner.knowledge ?? []).map((card) => ({ scene: card.scene, title: card.title, sourceId: card.source.path, sha256: card.source.sha256, quote: card.source.quote })),
      },
      memory: { entryCount: status.entryCount ?? 0, revisions: status.revisions ?? 0, lastAt: status.lastAt ?? null },
      publishedSummaries: summaries.map((record) => ({
        entryId: record.entryId,
        title: record.title ?? null,
        summary: record.publishedSummary,
        revision: record.revision,
        publishedAt: record.publishedAt ?? null,
        expiresAt: record.expiresAt ?? null,
      })),
    };
  });
  return {
    schema: 'member-memory/management-view-v1',
    viewer,
    teamId: registry.teamId,
    subjectCount: subjects.length,
    expectedSubjects: SUBJECT_COUNT,
    unexpectedSubjects: subjects.length === SUBJECT_COUNT ? [] : subjects.map((subject) => subject.id),
    subjects,
    statement: '管理视图只展示岗位元数据与已批准发布的摘要；能力仍是 declared，经验可信度仍需独立审阅。',
  };
}
