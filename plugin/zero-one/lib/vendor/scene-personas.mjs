// 场景级人设加载与查询（member-memory/scene-persona v1）
//
// 为什么单独一层：知识卡（knowledge.json）是「这个场景要做对什么」，场景人设是「这个岗位在这个场景里怎么说话、先做什么、守什么线」。
// 两者都按场景索引，但来源、更新节奏与读者不同，所以不合并进 owners.json / knowledge.json，避免重建知识卡时把人设冲掉。
//
// 设计边界（写进代码的拒绝路径，不是注释）：
// - 每条人设必须带 sources{path,sha256,quote}：现场读文件重算 sha256，引文必须命中，且在该文件里唯一。
//   唯一性是硬要求：indexOf 只取第一处，重复引文会让锚点指向「第一处」而不是要引用的那处（见 t53 经验）。
// - 结构是 owner → domain → scene → {persona, voice, firstMove, guardrails[], sources[]}；
//   同一主体不同场景的 persona 文本必须不同，不允许一个岗位级 role 复制到两个场景。
// - 查询接口对未知 owner / 未知 scene 返回明确空结果（ok:false + reason），不抛错、不回落成岗位级人设。
// - 人设是 declared（岗位定义），不是实测能力，也不替代知识卡与经验。

import { createHash } from 'node:crypto';
import * as fs from 'node:fs/promises';
import path from 'node:path';

export const SCENE_PERSONA_SCHEMA = 'member-memory/scene-personas-v1';
export const SCENE_PERSONA_EXPORT_SCHEMA = 'member-memory/scene-persona-export-v1';

const OWNER_ID = /^[a-z0-9][a-z0-9-]{1,63}$/;
const SHA256_HEX = /^[0-9a-f]{64}$/i;
const fail = (message, code) => Object.assign(new Error(message), { code });
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const nonEmpty = (value) => typeof value === 'string' && value.trim().length > 0;

async function withinBases(actual, bases) {
  if (!bases.length) return true;
  const roots = await Promise.all(bases.map((base) => fs.realpath(base).catch(() => null)));
  return roots.some((root) => {
    if (!root) return false;
    const rel = path.relative(root, actual);
    return rel === '' || (!rel.startsWith(`..${path.sep}`) && rel !== '..' && !path.isAbsolute(rel));
  });
}

// 读来源 + 重算 sha256 + 定位引文；引文不唯一直接拒绝（避免锚到「第一处」）。
async function readSource(source, { sourceId, index, bases, cache, ownerId, sceneKey }) {
  if (!source || typeof source !== 'object') throw fail(`${sceneKey} 的 sources[${index}] 不是对象`, 'SCENE_PERSONA_SCHEMA');
  if (!nonEmpty(source.sourceId)) throw fail(`${sceneKey} 的 sources[${index}] 缺 sourceId`, 'SCENE_PERSONA_SCHEMA');
  if (!nonEmpty(source.path)) throw fail(`${sceneKey}.${source.sourceId} 缺 path`, 'SCENE_PERSONA_SCHEMA');
  if (!nonEmpty(source.sha256) || !SHA256_HEX.test(source.sha256)) throw fail(`${sceneKey}.${source.sourceId} 的 sha256 必须是 64 位十六进制`, 'SCENE_PERSONA_SCHEMA');
  if (!nonEmpty(source.quote)) throw fail(`${sceneKey}.${source.sourceId} 缺逐字引文`, 'SCENE_PERSONA_UNCITED');

  let real;
  try { real = await fs.realpath(source.path); }
  catch (error) { throw fail(`来源不可读：${source.path}（${error.code ?? error.message}）`, 'SCENE_PERSONA_SOURCE_MISSING'); }

  const key = `${real}|${source.sha256.toLowerCase()}`;
  if (!cache.has(key)) {
    if (!(await withinBases(real, bases))) throw fail(`来源超出授权根：${source.path}`, 'SCENE_PERSONA_SOURCE_ESCAPE');
    const bytes = await fs.readFile(real);
    const actual = digest(bytes);
    if (actual !== source.sha256.toLowerCase()) {
      throw fail(`来源 sha256 不符：${source.path} 期望 ${source.sha256} 实得 ${actual}`, 'SCENE_PERSONA_SOURCE_STALE');
    }
    cache.set(key, { bytes, text: bytes.toString('utf8'), sha256: actual });
  }
  const loaded = cache.get(key);
  const start = loaded.text.indexOf(source.quote);
  if (start < 0) throw fail(`${sceneKey}.${source.sourceId} 的引文不在来源里：${source.quote.slice(0, 40)}…`, 'SCENE_PERSONA_QUOTE_NOT_FOUND');
  if (loaded.text.indexOf(source.quote, start + 1) >= 0) {
    // 重复引文：锚点只能证明「文件里有这句话」，不能指明是哪一处，拒绝而不是猜。
    throw fail(`${sceneKey}.${source.sourceId} 的引文在来源里出现多次，锚点不唯一：${source.quote.slice(0, 40)}…`, 'SCENE_PERSONA_QUOTE_AMBIGUOUS');
  }
  return {
    sourceId: source.sourceId,
    path: real.split(path.sep).join('/'),
    sha256: loaded.sha256,
    bytes: loaded.bytes.length,
    quote: source.quote,
    start,
    end: start + source.quote.length,
    ownerId,
  };
}

export async function loadScenePersonas({ file, sourceBases = [], registry = null, strictSources = true } = {}) {
  if (typeof file !== 'string' || !file) throw fail('需要 file（scene-personas.json 路径）', 'SCENE_PERSONA_INPUT');

  let doc;
  try {
    doc = JSON.parse(await fs.readFile(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') throw fail(`场景人设文件不存在：${file}`, 'SCENE_PERSONA_MISSING');
    if (error instanceof SyntaxError) throw fail(`场景人设不是合法 JSON：${error.message}`, 'SCENE_PERSONA_PARSE');
    throw error;
  }
  if (!doc || doc.schema !== SCENE_PERSONA_SCHEMA) throw fail(`未知场景人设 schema：${JSON.stringify(doc?.schema)}`, 'SCENE_PERSONA_SCHEMA');
  if (!Array.isArray(doc.subjects) || !doc.subjects.length) throw fail('subjects 必须是非空数组', 'SCENE_PERSONA_SCHEMA');

  const bases = sourceBases.map((base) => path.resolve(base));
  const cache = new Map();
  const warnings = [];
  const entries = [];
  const byKey = new Map();
  const tree = [];
  const subjects = [];

  for (const subject of doc.subjects) {
    if (!subject || !nonEmpty(subject.ownerId) || !OWNER_ID.test(subject.ownerId)) {
      throw fail(`非法 ownerId：${JSON.stringify(subject?.ownerId)}`, 'SCENE_PERSONA_SCHEMA');
    }
    if (subjects.includes(subject.ownerId)) throw fail(`ownerId 重复：${subject.ownerId}`, 'SCENE_PERSONA_SCHEMA');
    const owner = registry?.byId?.get(subject.ownerId) ?? null;
    if (registry && !owner) throw fail(`未知 owner：${subject.ownerId}`, 'SCENE_PERSONA_UNKNOWN_OWNER');
    subjects.push(subject.ownerId);

    if (!Array.isArray(subject.domains) || !subject.domains.length) throw fail(`${subject.ownerId} 的 domains 必须是非空数组`, 'SCENE_PERSONA_SCHEMA');

    const seenDomains = new Set();
    const personaByScene = new Map();
    const treeDomains = [];

    for (const domain of subject.domains) {
      if (!nonEmpty(domain?.domain)) throw fail(`${subject.ownerId} 有 domain 缺名称`, 'SCENE_PERSONA_SCHEMA');
      if (seenDomains.has(domain.domain)) throw fail(`${subject.ownerId} 的 domain 重复：${domain.domain}`, 'SCENE_PERSONA_SCHEMA');
      seenDomains.add(domain.domain);
      if (owner && !owner.domain.includes(domain.domain)) {
        throw fail(`${subject.ownerId} 未声明该领域：${domain.domain}（owners.json 里是 ${owner.domain.join(' / ')}）`, 'SCENE_PERSONA_UNKNOWN_DOMAIN');
      }
      if (!Array.isArray(domain.scenes) || !domain.scenes.length) throw fail(`${subject.ownerId}/${domain.domain} 的 scenes 必须是非空数组`, 'SCENE_PERSONA_SCHEMA');

      const treeScenes = [];
      const seenScenes = new Set();
      for (const scene of domain.scenes) {
        if (!nonEmpty(scene?.scene)) throw fail(`${subject.ownerId}/${domain.domain} 有场景缺 scene 名`, 'SCENE_PERSONA_SCHEMA');
        const sceneKey = `${subject.ownerId}/${domain.domain}/${scene.scene}`;
        if (seenScenes.has(scene.scene)) throw fail(`${subject.ownerId}/${domain.domain} 的场景重复：${scene.scene}`, 'SCENE_PERSONA_SCHEMA');
        seenScenes.add(scene.scene);
        if (owner && !owner.scenes.includes(scene.scene)) {
          throw fail(`${subject.ownerId} 未声明场景：${scene.scene}（owners.json 里是 ${owner.scenes.join('、')}）`, 'SCENE_PERSONA_SCENE_NOT_DECLARED');
        }
        if (!nonEmpty(scene.persona)) throw fail(`${sceneKey} 缺 persona 文本`, 'SCENE_PERSONA_SCHEMA');
        if (personaByScene.has(scene.persona.trim())) {
          // 同一主体两个场景写同一段人设 = 没有场景级人设，只是把岗位级 role 复制了一遍。
          throw fail(`${subject.ownerId} 的 ${scene.scene} 与 ${personaByScene.get(scene.persona.trim())} 使用了同一段 persona 文本`, 'SCENE_PERSONA_NOT_SCENE_SPECIFIC');
        }
        personaByScene.set(scene.persona.trim(), scene.scene);
        for (const field of ['voice', 'firstMove']) {
          if (scene[field] !== undefined && !nonEmpty(scene[field])) throw fail(`${sceneKey} 的 ${field} 不能是空串`, 'SCENE_PERSONA_SCHEMA');
        }
        if (scene.guardrails !== undefined) {
          if (!Array.isArray(scene.guardrails) || scene.guardrails.some((item) => !nonEmpty(item))) {
            throw fail(`${sceneKey} 的 guardrails 必须是字符串数组`, 'SCENE_PERSONA_SCHEMA');
          }
        }
        if (!Array.isArray(scene.sources) || !scene.sources.length) throw fail(`${sceneKey} 至少要有 1 个来源`, 'SCENE_PERSONA_UNCITED');

        const sources = [];
        for (const [index, source] of scene.sources.entries()) {
          try {
            sources.push(await readSource(source, { sourceId: source?.sourceId, index, bases, cache, ownerId: subject.ownerId, sceneKey }));
          } catch (error) {
            if (strictSources) throw error;
            warnings.push({ ownerId: subject.ownerId, scene: scene.scene, code: error.code ?? 'SCENE_PERSONA_SOURCE', path: source?.path ?? null });
          }
        }

        const record = {
          ownerId: subject.ownerId,
          domain: domain.domain,
          scene: scene.scene,
          persona: scene.persona,
          voice: scene.voice ?? null,
          firstMove: scene.firstMove ?? null,
          guardrails: [...(scene.guardrails ?? [])],
          sources: sources.map(({ ownerId: _ownerId, ...rest }) => rest),
          sourceStatus: sources.length === scene.sources.length ? 'verified' : 'partial',
        };
        const key = `${subject.ownerId}|${scene.scene}`;
        if (byKey.has(key)) throw fail(`同一 owner 的同一场景出现多次：${key}`, 'SCENE_PERSONA_SCHEMA');
        byKey.set(key, record);
        entries.push(record);
        treeScenes.push({ scene: record.scene, persona: record.persona, voice: record.voice, firstMove: record.firstMove, guardrails: record.guardrails, sources: record.sources });
      }
      treeDomains.push({ domain: domain.domain, scenes: treeScenes });
    }
    tree.push({ ownerId: subject.ownerId, domains: treeDomains });
  }

  return {
    schema: SCENE_PERSONA_SCHEMA,
    file,
    statement: doc.statement ?? '',
    subjects,
    entries,
    byKey,
    tree,
    warnings,
  };
}

// 别名归一：captain/lead → zero-one（与 personas.byId 一致）。
function canonical(loaded, ownerId, registry) {
  const owner = registry?.byId?.get(ownerId) ?? null;
  if (owner) return owner.id;
  return loaded?.subjects?.includes(ownerId) ? ownerId : null;
}

// 查询接口：按 (ownerId, scene) 取场景人设。未知 owner / 未知 scene 返回明确空结果，不抛错、不回落。
export function getScenePersona(loaded, { ownerId, scene, registry = null } = {}) {
  const base = { ownerId: typeof ownerId === 'string' ? ownerId : null, scene: typeof scene === 'string' ? scene : null };
  if (!loaded || !Array.isArray(loaded.entries)) return { ok: false, reason: 'SCENE_PERSONA_NOT_LOADED', ...base };
  if (!nonEmpty(ownerId) || !nonEmpty(scene)) return { ok: false, reason: 'INVALID_QUERY', ...base };
  const id = canonical(loaded, ownerId, registry);
  if (!id) return { ok: false, reason: 'UNKNOWN_OWNER', ...base };
  const record = loaded.byKey.get(`${id}|${scene}`);
  if (!record) {
    const knownScenes = loaded.entries.filter((entry) => entry.ownerId === id).map((entry) => entry.scene);
    return { ok: false, reason: 'NO_PERSONA_FOR_SCENE', ...base, ownerId: id, knownScenes };
  }
  return { ok: true, ...record };
}

export function listScenePersonas(loaded, { ownerId, registry = null } = {}) {
  if (!loaded || !Array.isArray(loaded.entries) || !nonEmpty(ownerId)) return [];
  const id = canonical(loaded, ownerId, registry);
  if (!id) return [];
  return loaded.entries.filter((entry) => entry.ownerId === id);
}

const clip = (value, max) => (value.length <= max ? value : `${value.slice(0, max - 1)}…`);

// 派工上下文里的场景人设行；取不到就返回空串（调用方据此决定是否加行，不替它编人设）。
export function renderScenePersona(loaded, { ownerId, scene, registry = null, maxChars = 600 } = {}) {
  const found = getScenePersona(loaded, { ownerId, scene, registry });
  if (!found.ok) return '';
  const lines = [`场景人设（${found.domain}｜${found.scene}，declared）：${found.persona}`];
  if (found.voice) lines.push(`语气：${found.voice}`);
  if (found.firstMove) lines.push(`先做：${found.firstMove}`);
  if (found.guardrails.length) lines.push(`守线：${found.guardrails.join('；')}`);
  for (const source of found.sources.slice(0, 2)) {
    lines.push(`人设依据：[${source.path.split('/').pop()}@${source.sha256.slice(0, 12)}] ${JSON.stringify(source.quote.slice(0, 60))}`);
  }
  return clip(lines.join('\n'), maxChars);
}

// 覆盖率：声明场景里哪些还没有场景人设（事实登记，不改判任何验收结论）。
export function scenePersonaCoverage(loaded, { registry = null } = {}) {
  const declared = [];
  if (registry?.owners) {
    for (const owner of registry.owners) {
      if (owner.kind !== 'position') continue;
      for (const scene of owner.scenes) declared.push({ ownerId: owner.id, scene });
    }
  }
  const covered = new Set((loaded?.entries ?? []).map((entry) => `${entry.ownerId}|${entry.scene}`));
  const uncovered = declared.filter((item) => !covered.has(`${item.ownerId}|${item.scene}`));
  return {
    subjects: loaded?.subjects?.length ?? 0,
    entries: loaded?.entries?.length ?? 0,
    domains: new Set((loaded?.entries ?? []).map((entry) => `${entry.ownerId}|${entry.domain}`)).size,
    declaredScenes: declared.length,
    coveredScenes: declared.filter((item) => covered.has(`${item.ownerId}|${item.scene}`)).length,
    uncovered,
  };
}

// 回读校验：重新读每个来源，比 sha256 与 [start,end) 引文切片；源文件一变就失败。
export async function verifyScenePersonas(loaded) {
  const checks = [];
  for (const entry of loaded?.entries ?? []) {
    for (const source of entry.sources) {
      let bytes;
      try { bytes = await fs.readFile(source.path); }
      catch (error) {
        checks.push({ ownerId: entry.ownerId, scene: entry.scene, sourceId: source.sourceId, status: 'failed', problem: `不可读：${error.code ?? error.message}` });
        continue;
      }
      const text = bytes.toString('utf8');
      const sliceOk = text.slice(source.start, source.end) === source.quote;
      const shaOk = digest(bytes) === source.sha256;
      checks.push({
        ownerId: entry.ownerId,
        scene: entry.scene,
        sourceId: source.sourceId,
        status: sliceOk && shaOk ? 'passed' : 'failed',
        problem: sliceOk && shaOk ? null : (shaOk ? '引文区间失效' : '来源已变更'),
      });
    }
  }
  const failures = checks.filter((check) => check.status === 'failed');
  return { ok: failures.length === 0, checks, failures };
}

// 给 Host/UI 的投影：结构照 domain→scene→persona 输出，来源只给 path/sha256/quote，不带运行期缓存字段。
export function exportScenePersonas(loaded) {
  return {
    schema: SCENE_PERSONA_EXPORT_SCHEMA,
    generatedFrom: loaded?.file ?? null,
    statement: '场景级人设是岗位定义（declared），来源可核，但不是实测能力，也不替代知识卡与经验。',
    subjects: (loaded?.tree ?? []).map((subject) => ({
      ownerId: subject.ownerId,
      domains: subject.domains.map((domain) => ({
        domain: domain.domain,
        scenes: domain.scenes.map((scene) => ({
          scene: scene.scene,
          persona: scene.persona,
          voice: scene.voice,
          firstMove: scene.firstMove,
          guardrails: scene.guardrails,
          sources: scene.sources.map((source) => ({ sourceId: source.sourceId, path: source.path, sha256: source.sha256, quote: source.quote, start: source.start, end: source.end })),
        })),
      })),
    })),
  };
}
