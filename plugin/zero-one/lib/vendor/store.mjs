// 成员证据记忆存储（member-memory/store v1）
//
// 三条硬约束，代码里不是注释而是拒绝路径：
// 1. 只写自己：actorId 必须等于 ownerId，跨 owner 写入与代写一律 MEMBER_MEMORY_CROSS_OWNER。
// 2. 无来源不入库：每条经验至少 1 个来源，写入时读原文件重算 sha256 + 定位逐字引文（UTF16 [start,end)），
//    引文不在文件里就拒绝；客户端自带的 sha256/timestamp/history/revision 一律视为伪造字段而拒绝。
// 3. 自评不等于验收：reviewed 只能由非作者给出四个检查全 passed 且带 exitCode=0 命令记录；作者自审直接拒绝。
// 任何"已验证能力"声明只能进能力账本，不能由本模块写。

import { createHash } from 'node:crypto';
import * as fs from 'node:fs/promises';
import path from 'node:path';

export const STORE_SCHEMA = 'member-memory/store-v1';
export const ENTRY_SCHEMA = 'member-memory/entry-v1';
export const LIMITS = Object.freeze({
  text: 8000,
  quote: 4000,
  sources: 8,
  entriesPerOwner: 200,
  shortText: 2000,
  readers: 64,
  sourceBytes: 4 * 1024 * 1024,
});

const fail = (message, code) => Object.assign(new Error(message), { code });
const digest = (value) => createHash('sha256').update(value).digest('hex');

function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
}

const queues = new Map();
function serial(key, action) {
  const previous = queues.get(key) ?? Promise.resolve();
  const current = previous.catch(() => {}).then(action);
  queues.set(key, current);
  return current.finally(() => {
    if (queues.get(key) === current) queues.delete(key);
  });
}

async function ensureDir(target) {
  await fs.mkdir(target, { recursive: true });
}

async function readJson(target) {
  try {
    return JSON.parse(await fs.readFile(target, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    if (error instanceof SyntaxError) throw fail(`记录不是合法 JSON：${target}`, 'MEMBER_MEMORY_CORRUPT');
    throw error;
  }
}

async function writeAtomic(target, content) {
  await ensureDir(path.dirname(target));
  const temporary = `${target}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const handle = await fs.open(temporary, 'wx');
  try {
    await handle.writeFile(content, 'utf8');
    await handle.sync();
  } finally {
    await handle.close();
  }
  await fs.rename(temporary, target);
}

async function writeImmutable(target, content) {
  await ensureDir(path.dirname(target));
  const handle = await fs.open(target, 'wx');
  try {
    await handle.writeFile(content, 'utf8');
    await handle.sync();
  } finally {
    await handle.close();
  }
}

const requireText = (value, field, maximum = LIMITS.shortText) => {
  if (typeof value !== 'string' || !value.trim()) throw fail(`${field} 不能为空`, 'MEMBER_MEMORY_INPUT');
  if (value.length > maximum) throw fail(`${field} 超过 ${maximum} 字符`, 'MEMBER_MEMORY_LIMIT');
  return value.trim();
};

const FORBIDDEN_INPUT = ['createdAt', 'recordedAt', 'revision', 'entryId', 'status', 'review', 'history', 'updatedAt', 'nodeId'];

// 一个修订的内容指纹：绑定正文、来源、claim、关联与可见性；不含修订号/时间/状态等存储自有字段。
const hashOf = (record) => digest(canonical({
  entryId: record.entryId,
  title: record.title,
  text: record.text,
  conditions: record.conditions,
  exceptions: record.exceptions,
  sources: record.sources,
  claims: record.claims,
  relatesTo: record.relatesTo,
  visibility: record.visibility,
  readers: record.readers,
  purpose: record.purpose,
  published: record.published ?? false,
  proposedSummary: record.proposedSummary ?? null,
  publishedSummary: record.publishedSummary ?? null,
  summaryHash: record.summaryHash ?? null,
  reviewReaders: record.reviewReaders ?? [],
  expiresAt: record.expiresAt,
}));

export function createMemberMemory({ root, owners, clock, sourceBases } = {}) {
  if (typeof root !== 'string' || !path.isAbsolute(root)) throw fail('root 必须是绝对路径', 'MEMBER_MEMORY_INPUT');
  if (typeof owners !== 'object' || owners === null) throw fail('owners 必须是数组或 registry', 'MEMBER_MEMORY_INPUT');
  if (typeof clock !== 'function') throw fail('clock 必须是可信时钟函数（不让模型自报时间）', 'MEMBER_MEMORY_INPUT');

  const list = Array.isArray(owners) ? owners : owners.owners;
  if (!Array.isArray(list) || !list.length) throw fail('owners 为空', 'MEMBER_MEMORY_INPUT');
  const registry = new Map();
  for (const owner of list) {
    const id = typeof owner === 'string' ? owner : owner?.id;
    if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9-]{1,63}$/.test(id)) throw fail(`非法 owner：${JSON.stringify(id)}`, 'MEMBER_MEMORY_INPUT');
    if (registry.has(id)) throw fail(`owner 重复：${id}`, 'MEMBER_MEMORY_INPUT');
    registry.set(id, { id, displayName: owner?.displayName ?? id, kind: owner?.kind ?? 'position' });
  }

  const storeRoot = path.resolve(root);
  const ownerRoot = (ownerId) => path.join(storeRoot, 'owners', ownerId);
  const entryRoot = (ownerId, entryId) => {
    if (!/^exp_[a-f0-9]{64}$/.test(entryId)) throw fail('Invalid entry id', 'MEMBER_MEMORY_INPUT');
    return path.join(ownerRoot(ownerId), 'entries', entryId);
  };
  const journalPath = path.join(storeRoot, 'journal.jsonl');
  const indexPath = path.join(storeRoot, 'index.json');
  const relationsPath = path.join(storeRoot, 'relations.json');
  const metaPath = path.join(storeRoot, 'meta.json');
  const bases = (sourceBases ?? [process.cwd()]).map((item) => path.resolve(item));
  const queueKey = process.platform === 'win32' ? storeRoot.toLowerCase() : storeRoot;

  const now = () => {
    const value = clock();
    if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) throw fail('clock 必须返回可解析的 ISO 时间', 'MEMBER_MEMORY_CLOCK');
    return new Date(Date.parse(value)).toISOString();
  };

  const assertActor = (actorId) => {
    if (typeof actorId !== 'string' || !registry.has(actorId)) throw fail(`未知 actor：${JSON.stringify(actorId)}`, 'MEMBER_MEMORY_ACTOR');
    return registry.get(actorId);
  };
  const assertSelf = (actorId, ownerId) => {
    assertActor(actorId);
    if (!registry.has(ownerId)) throw fail(`未知 owner：${ownerId}`, 'MEMBER_MEMORY_OWNER');
    if (actorId !== ownerId) {
      throw fail(`只写自己：${actorId} 不能写 ${ownerId} 的私有记忆（代写与伪造历史一律拒绝）`, 'MEMBER_MEMORY_CROSS_OWNER');
    }
  };

  async function journal(record) {
    await ensureDir(storeRoot);
    const value = { schema: 'member-memory/journal-v1', at: now(), ...record };
    const handle = await fs.open(journalPath, 'a');
    try {
      await handle.writeFile(`${JSON.stringify(value)}\n`, 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
    return value;
  }

  async function resolveSource(source) {
    if (!source || typeof source !== 'object') throw fail('source 必须是对象', 'MEMBER_MEMORY_SOURCE');
    const sourceId = requireText(source.sourceId, 'source.sourceId', 128);
    const quote = requireText(source.quote, 'source.quote', LIMITS.quote);
    if (typeof source.path !== 'string' || !source.path.trim()) throw fail('source.path 必须给出', 'MEMBER_MEMORY_SOURCE');
    const candidates = path.isAbsolute(source.path) ? [source.path] : bases.map((base) => path.join(base, source.path));
    let chosen = null;
    let bytes = null;
    for (const candidate of candidates) {
      try {
        const stat = await fs.stat(candidate);
        if (!stat.isFile()) continue;
        if (stat.size > LIMITS.sourceBytes) throw fail(`来源文件超过 ${LIMITS.sourceBytes} 字节：${candidate}`, 'MEMBER_MEMORY_LIMIT');
        const actual = await fs.realpath(candidate);
        const allowed = await Promise.all(bases.map(base => fs.realpath(base)));
        if (!allowed.some(base => { const rel = path.relative(base, actual); return rel === '' || (!rel.startsWith('..' + path.sep) && rel !== '..' && !path.isAbsolute(rel)); })) throw fail('来源超出授权根', 'MEMBER_MEMORY_SOURCE_ESCAPE');
        bytes = await fs.readFile(actual);
        chosen = actual;
        break;
      } catch (error) {
        if (['MEMBER_MEMORY_LIMIT','MEMBER_MEMORY_SOURCE_ESCAPE'].includes(error.code)) throw error;
      }
    }
    if (!chosen) throw fail(`来源不存在：${source.path}`, 'MEMBER_MEMORY_SOURCE_MISSING');
    const text = bytes.toString('utf8');
    const start = text.indexOf(quote);
    if (start < 0) throw fail(`引文不在来源里：${sourceId} / ${quote.slice(0, 40)}…`, 'MEMBER_MEMORY_QUOTE_NOT_FOUND');
    if (source.sha256 && source.sha256.toLowerCase() !== digest(bytes)) throw fail(`来源 sha256 与声明不符：${sourceId}`, 'MEMBER_MEMORY_SOURCE_STALE');
    return { sourceId, path: chosen.split(path.sep).join('/'), sha256: digest(bytes), bytes: bytes.length, quote, start, end: start + quote.length };
  }

  function buildBody({ ownerId, kind, domain, scene, title, text, conditions, exceptions, sources, claims, relatesTo }) {
    const identity = {
      ownerId,
      kind,
      title,
      text,
      conditions,
      exceptions,
      sources: sources.map(({ sourceId, sha256, start, end }) => ({ sourceId, sha256, start, end })),
      claims,
    };
    const entryId = `exp_${digest(canonical(identity))}`;
    return {
      schema: ENTRY_SCHEMA,
      entryId,
      ownerId,
      kind,
      domain,
      scene,
      title,
      text,
      conditions,
      exceptions,
      sources,
      claims,
      relatesTo,
    };
  }

  async function loadCurrent(ownerId, entryId) {
    const pointer = await readJson(path.join(entryRoot(ownerId, entryId), 'current.json'));
    if (!pointer) throw fail(`未知条目：${entryId}`, 'MEMBER_MEMORY_UNKNOWN_ENTRY');
    const record = await readJson(path.join(entryRoot(ownerId, entryId), `rev-${pointer.revision}.json`));
    if (!record) throw fail(`条目修订缺失：${entryId} r${pointer.revision}`, 'MEMBER_MEMORY_CORRUPT');
    return { pointer, record };
  }

  async function findOwnerOf(entryId) {
    for (const ownerId of registry.keys()) {
      const pointer = await readJson(path.join(entryRoot(ownerId, entryId), 'current.json'));
      if (pointer) return ownerId;
    }
    return null;
  }

  function normalizeShare({ ownerId, readers, purpose, expiresAt }) {
    if (!Array.isArray(readers) || !readers.length) throw fail('共享必须给出明确的读者列表', 'MEMBER_MEMORY_SHARE');
    if (readers.length > LIMITS.readers) throw fail(`读者最多 ${LIMITS.readers} 个`, 'MEMBER_MEMORY_LIMIT');
    const clean = [...new Set(readers)];
    for (const reader of clean) {
      if (reader === ownerId) throw fail('读者列表里不要放作者自己', 'MEMBER_MEMORY_SHARE');
      if (!registry.has(reader)) throw fail(`未登记读者：${reader}`, 'MEMBER_MEMORY_OWNER');
    }
    const cleanPurpose = requireText(purpose, 'purpose', 500);
    let cleanExpiry = null;
    if (expiresAt !== null && expiresAt !== undefined) {
      if (typeof expiresAt !== 'string' || Number.isNaN(Date.parse(expiresAt))) throw fail('expiresAt 必须是可解析时间', 'MEMBER_MEMORY_INPUT');
      cleanExpiry = new Date(Date.parse(expiresAt)).toISOString();
      if (Date.parse(cleanExpiry) <= Date.parse(now())) throw fail('expiresAt 必须晚于当前时间', 'MEMBER_MEMORY_INPUT');
    }
    return { readers: clean, purpose: cleanPurpose, expiresAt: cleanExpiry };
  }

  function publishedProjection(record) {
    return { entryId: record.entryId, ownerId: record.ownerId, revision: record.revision, status: record.status, visibility: 'shared', published: true, publishedSummary: record.publishedSummary, summaryHash: record.summaryHash, scene: record.scene ?? null, domain: record.domain ?? null, revisionHash: record.revisionHash ?? null, publishedAt: record.publishedAt ?? null, updatedAt: record.updatedAt ?? null, sources: record.sources.map(({sourceId,sha256}) => ({sourceId,sha256})) };
  }

  async function summarize(record) {
    return {
      entryId: record.entryId,
      ownerId: record.ownerId,
      title: record.title,
      revision: record.revision,
      status: record.status,
      visibility: record.visibility,
      readers: record.readers,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }

  async function addEntry(input) {
    const {
      actorId,
      ownerId,
      kind = 'experience',
      domain,
      scene,
      title,
      text,
      conditions = '未提供',
      exceptions = '未提供',
      sources,
      claims = [],
      relatesTo = [],
      visibility = 'private',
      readers = [],
      purpose = null,
      expiresAt = null,
    } = input ?? {};

    if (!input || typeof input !== 'object') throw fail('需要输入对象', 'MEMBER_MEMORY_INPUT');
    for (const key of FORBIDDEN_INPUT) {
      if (Object.hasOwn(input, key)) throw fail(`输入不得自带 ${key}：时间/修订/历史/状态由存储生成`, 'MEMBER_MEMORY_FORGED_FIELD');
    }
    assertSelf(actorId, ownerId);
    if (!['experience', 'observation', 'decision'].includes(kind)) throw fail(`未知条目类型：${kind}`, 'MEMBER_MEMORY_INPUT');
    const cleanTitle = requireText(title, 'title', 200);
    const cleanText = requireText(text, 'text', LIMITS.text);
    const cleanDomain = requireText(domain, 'domain', 200);
    const cleanScene = requireText(scene, 'scene', 200);
    const cleanConditions = requireText(conditions, 'conditions', LIMITS.shortText);
    const cleanExceptions = requireText(exceptions, 'exceptions', LIMITS.shortText);
    if (!Array.isArray(sources) || !sources.length) throw fail('至少 1 个来源；无来源不入库', 'MEMBER_MEMORY_NO_SOURCE');
    if (sources.length > LIMITS.sources) throw fail(`来源最多 ${LIMITS.sources} 个`, 'MEMBER_MEMORY_LIMIT');
    if (!['private', 'shared'].includes(visibility)) throw fail(`未知可见性：${visibility}`, 'MEMBER_MEMORY_INPUT');
    if (visibility === 'private' && ((Array.isArray(readers) && readers.length) || purpose !== null || expiresAt !== null)) {
      throw fail('private 条目不应带读者/用途/期限；要共享请显式 visibility=shared', 'MEMBER_MEMORY_SHARE');
    }
    const share = visibility === 'shared' ? normalizeShare({ ownerId, readers, purpose, expiresAt }) : null;

    return serial(queueKey, async () => {
      const resolved = [];
      for (const source of sources) resolved.push(await resolveSource(source));
      const sourceIds = new Set(resolved.map((source) => source.sourceId));
      const cleanClaims = (Array.isArray(claims) ? claims : []).map((claim) => {
        const capabilityId = requireText(claim?.capabilityId, 'claim.capabilityId', 128);
        if (claim.status === 'verified') {
          throw fail('本模块不接受 verified 能力声明：实测/独立验收属于能力账本，须非作者复核', 'MEMBER_MEMORY_VERIFIED_FORBIDDEN');
        }
        if (claim.status !== 'observed') throw fail(`claim.status 只允许 observed：${claim.status}`, 'MEMBER_MEMORY_INPUT');
        const ids = Array.isArray(claim.sourceIds) ? claim.sourceIds : [];
        if (!ids.length) throw fail(`claim ${capabilityId} 必须指向本条目内的来源`, 'MEMBER_MEMORY_NO_SOURCE');
        for (const id of ids) {
          if (!sourceIds.has(id)) throw fail(`claim ${capabilityId} 引用了条目外的来源 ${id}`, 'MEMBER_MEMORY_SOURCE_SCOPE');
        }
        return { capabilityId, status: 'observed', sourceIds: [...new Set(ids)] };
      });
      const cleanRelates = (Array.isArray(relatesTo) ? relatesTo : []).map((target) => requireText(target, 'relatesTo', 200));
      for (const target of cleanRelates) {
        if (!/^(?:entry:exp_[a-f0-9]{64}|member:[a-z0-9-]+|neuron:[a-z]+:[a-f0-9]{20})$/.test(target)) {
          throw fail(`关联目标格式不支持：${target}`, 'MEMBER_MEMORY_RELATION');
        }
        if (target.startsWith('member:')) {
          const targetOwner = target.slice('member:'.length);
          if (!registry.has(targetOwner)) throw fail(`关联到未登记 owner：${targetOwner}`, 'MEMBER_MEMORY_OWNER');
        }
        if (target.startsWith('entry:')) {
          const exists = await findOwnerOf(target.slice('entry:'.length));
          if (!exists) throw fail(`关联到不存在的条目：${target}`, 'MEMBER_MEMORY_UNKNOWN_ENTRY');
        }
      }

      const body = buildBody({
        ownerId,
        kind,
        domain: cleanDomain,
        scene: cleanScene,
        title: cleanTitle,
        text: cleanText,
        conditions: cleanConditions,
        exceptions: cleanExceptions,
        sources: resolved,
        claims: cleanClaims,
        relatesTo: cleanRelates,
      });

      const existing = await readJson(path.join(entryRoot(ownerId, body.entryId), 'current.json'));
      if (existing) {
        const { record } = await loadCurrent(ownerId, body.entryId);
        return { entryId: body.entryId, revision: record.revision, revisionHash: record.revisionHash, duplicate: true, record };
      }

      const ownerEntries = await fs.readdir(path.join(ownerRoot(ownerId), 'entries')).catch((error) => (error.code === 'ENOENT' ? [] : Promise.reject(error)));
      if (Array.isArray(ownerEntries) && ownerEntries.length >= LIMITS.entriesPerOwner) {
        throw fail(`该 owner 条目已达上限 ${LIMITS.entriesPerOwner}；先重构索引而不是继续追加`, 'MEMBER_MEMORY_LIMIT');
      }

      const at = now();
      const record = {
        ...body,
        revision: 1,
        visibility,
        readers: share?.readers ?? [],
        purpose: share?.purpose ?? null,
        expiresAt: share?.expiresAt ?? null,
        status: 'candidate',
        review: null,
        createdAt: at,
        updatedAt: at,
        createdBy: actorId,
      };
      record.revisionHash = hashOf(record);
      await writeImmutable(path.join(entryRoot(ownerId, body.entryId), 'rev-1.json'), `${JSON.stringify(record, null, 2)}\n`);
      await writeAtomic(path.join(entryRoot(ownerId, body.entryId), 'current.json'), `${JSON.stringify({ revision: 1, revisionHash: record.revisionHash }, null, 2)}\n`);
      await journal({
        op: 'create',
        actorId,
        ownerId,
        entryId: body.entryId,
        revision: 1,
        revisionHash: record.revisionHash,
        visibility,
        readers: record.readers,
        sources: resolved.map((source) => ({ sourceId: source.sourceId, sha256: source.sha256 })),
      });
      return {
        entryId: body.entryId,
        revision: 1,
        revisionHash: record.revisionHash,
        duplicate: false,
        nodeId: `exp:${digest(body.entryId).slice(0, 20)}`,
        visibility,
        readers: record.readers,
        status: 'candidate',
      };
    });
  }

  async function reviseEntry({ actorId, entryId, revision, patch } = {}) {
    if (!patch || typeof patch !== 'object') throw fail('需要 patch', 'MEMBER_MEMORY_INPUT');
    for (const key of FORBIDDEN_INPUT) {
      if (Object.hasOwn(patch, key)) throw fail(`patch 不得自带 ${key}`, 'MEMBER_MEMORY_FORGED_FIELD');
    }
    const ownerId = await findOwnerOf(entryId);
    if (!ownerId) throw fail(`未知条目：${entryId}`, 'MEMBER_MEMORY_UNKNOWN_ENTRY');
    assertSelf(actorId, ownerId);
    return serial(queueKey, async () => {
      const { pointer, record } = await loadCurrent(ownerId, entryId);
      if (record.status === 'reviewed') throw fail('已审定的经验不允许直接改正文；需要新结论请新建条目', 'MEMBER_MEMORY_REVIEWED_LOCK');
      if (pointer.revision !== revision) {
        throw fail(`修订冲突：当前 r${pointer.revision}，请求基于 r${revision}`, 'MEMBER_MEMORY_REVISION_CONFLICT');
      }
      const merged = {
        title: patch.title !== undefined ? requireText(patch.title, 'title', 200) : record.title,
        text: patch.text !== undefined ? requireText(patch.text, 'text', LIMITS.text) : record.text,
        conditions: patch.conditions !== undefined ? requireText(patch.conditions, 'conditions', LIMITS.shortText) : record.conditions,
        exceptions: patch.exceptions !== undefined ? requireText(patch.exceptions, 'exceptions', LIMITS.shortText) : record.exceptions,
      };
      const next = {
        ...record,
        ...merged,
        published: false, reviewReaders: [], status: 'observed', review: null,
        revision: record.revision + 1,
        updatedAt: now(),
        updatedBy: actorId,
      };
      next.revisionHash = hashOf(next);
      if (next.revisionHash === record.revisionHash) return { entryId, revision: record.revision, revisionHash: record.revisionHash, duplicate: true };
      await writeImmutable(path.join(entryRoot(ownerId, entryId), `rev-${next.revision}.json`), `${JSON.stringify(next, null, 2)}\n`);
      await writeAtomic(path.join(entryRoot(ownerId, entryId), 'current.json'), `${JSON.stringify({ revision: next.revision, revisionHash: next.revisionHash }, null, 2)}\n`);
      await journal({ op: 'revise', actorId, ownerId, entryId, from: record.revision, to: next.revision, revisionHash: next.revisionHash });
      return { entryId, revision: next.revision, revisionHash: next.revisionHash, duplicate: false, previous: record.revision };
    });
  }

  async function shareEntry({ actorId, entryId, readers, purpose, expiresAt = null } = {}) {
    const ownerId = await findOwnerOf(entryId);
    if (!ownerId) throw fail(`未知条目：${entryId}`, 'MEMBER_MEMORY_UNKNOWN_ENTRY');
    assertSelf(actorId, ownerId);
    const share = normalizeShare({ ownerId, readers, purpose, expiresAt });
    return serial(queueKey, async () => {
      const { record } = await loadCurrent(ownerId, entryId);
      if (record.status === 'reviewed') throw fail('已审定的经验不允许直接改可见性；先走能力账本流程', 'MEMBER_MEMORY_REVIEWED_LOCK');
      const next = {
        ...record,
        revision: record.revision + 1,
        visibility: 'shared',
        readers: share.readers,
        purpose: share.purpose,
        expiresAt: share.expiresAt,
        updatedAt: now(),
        updatedBy: actorId,
      };
      next.revisionHash = hashOf(next);
      await writeImmutable(path.join(entryRoot(ownerId, entryId), `rev-${next.revision}.json`), `${JSON.stringify(next, null, 2)}\n`);
      await writeAtomic(path.join(entryRoot(ownerId, entryId), 'current.json'), `${JSON.stringify({ revision: next.revision, revisionHash: next.revisionHash }, null, 2)}\n`);
      await journal({ op: 'share', actorId, ownerId, entryId, revision: next.revision, readers: share.readers, purpose: share.purpose, expiresAt: share.expiresAt });
      return { entryId, revision: next.revision, visibility: 'shared', readers: share.readers, purpose: share.purpose, expiresAt: share.expiresAt };
    });
  }

  async function readEntry({ actorId, entryId, revision = null } = {}) {
    assertActor(actorId);
    const ownerId = await findOwnerOf(entryId);
    if (!ownerId) throw fail(`未知条目：${entryId}`, 'MEMBER_MEMORY_UNKNOWN_ENTRY');
    let record;
    if (revision === null) {
      ({ record } = await loadCurrent(ownerId, entryId));
    } else {
      if (!Number.isSafeInteger(revision) || revision < 1) throw fail('revision 必须是正整数', 'MEMBER_MEMORY_INPUT');
      record = await readJson(path.join(entryRoot(ownerId, entryId), `rev-${revision}.json`));
      if (!record) throw fail(`修订不存在：${entryId} r${revision}`, 'MEMBER_MEMORY_UNKNOWN_ENTRY');
    }
    if (actorId === ownerId) return { viewer: 'owner', record };
    const currentRecord = (await loadCurrent(ownerId, entryId)).record;
    if (currentRecord.reviewReaders?.includes(actorId) && record.revision === currentRecord.revision) return { viewer: 'reviewer', record };
    if (!record.published || record.status !== 'reviewed') throw fail('共享须先独立审阅并由作者发布', 'MEMBER_MEMORY_UNPUBLISHED');
    const latest = (await loadCurrent(ownerId, entryId)).record;
    if (!latest.published || !latest.readers.includes(actorId) || (latest.expiresAt && Date.parse(latest.expiresAt) <= Date.parse(now()))) throw fail('当前发布权限不允许历史读取', 'MEMBER_MEMORY_DENIED');
    if (record.visibility !== 'shared') throw fail('私有记忆：跨 owner 拒绝且不返回正文', 'MEMBER_MEMORY_DENIED');
    if (!record.readers.includes(actorId)) throw fail('不在该条目的读者列表里', 'MEMBER_MEMORY_DENIED');
    if (record.expiresAt && Date.parse(record.expiresAt) <= Date.parse(now())) throw fail('共享已过期', 'MEMBER_MEMORY_EXPIRED');
    const masked = publishedProjection(record);
    return { viewer: 'shared', record: masked };
  }

  async function listOwn({ actorId, ownerId } = {}) {
    assertSelf(actorId, ownerId);
    const dir = path.join(ownerRoot(ownerId), 'entries');
    const entries = await fs.readdir(dir).catch((error) => (error.code === 'ENOENT' ? [] : Promise.reject(error)));
    const result = [];
    for (const entryId of entries.sort()) {
      const { record } = await loadCurrent(ownerId, entryId);
      result.push(await summarize(record));
    }
    return result;
  }

  async function listSharedTo({ actorId } = {}) {
    assertActor(actorId);
    const result = [];
    for (const ownerId of registry.keys()) {
      if (ownerId === actorId) continue;
      const dir = path.join(ownerRoot(ownerId), 'entries');
      const entries = await fs.readdir(dir).catch((error) => (error.code === 'ENOENT' ? [] : Promise.reject(error)));
      for (const entryId of entries.sort()) {
        const { record } = await loadCurrent(ownerId, entryId);
        if (!record.published || record.status !== 'reviewed' || record.visibility !== 'shared' || !record.readers.includes(actorId)) continue;
        if (record.expiresAt && Date.parse(record.expiresAt) <= Date.parse(now())) continue;
        result.push(publishedProjection(record));
      }
    }
    return result;
  }

  // 人类管理视图专用：只汇总“已审阅并已发布”的摘要元数据，不返回私有正文、条件、例外或逐字引文。
  // 它不构成任何 agent 的读取授权；agent 仍走 readEntry 的 owner/reviewer/reader 判定。
  async function listPublished() {
    const result = [];
    for (const ownerId of registry.keys()) {
      const dir = path.join(ownerRoot(ownerId), 'entries');
      const entries = await fs.readdir(dir).catch((error) => (error.code === 'ENOENT' ? [] : Promise.reject(error)));
      for (const entryId of entries.sort()) {
        const { record } = await loadCurrent(ownerId, entryId);
        if (!record.published || record.status !== 'reviewed' || record.visibility !== 'shared' || !record.publishedSummary) continue;
        if (record.expiresAt && Date.parse(record.expiresAt) <= Date.parse(now())) continue;
        result.push(publishedProjection(record));
      }
    }
    return result;
  }

  async function reviewEntry({ actorId, entryId, revision, checks, commands, summary } = {}) {
    const ownerId = await findOwnerOf(entryId);
    if (!ownerId) throw fail(`未知条目：${entryId}`, 'MEMBER_MEMORY_UNKNOWN_ENTRY');
    assertActor(actorId);
    if (actorId === ownerId) throw fail('作者不得审核自己的经验：自评不是验收', 'MEMBER_MEMORY_SELF_REVIEW');
    const required = ['sourcesVerified', 'development', 'unseenTransfer', 'counterexample'];
    if (!checks || required.some((key) => checks[key] !== true)) {
      throw fail(`四项检查必须全部 true：${required.join('/')}`, 'MEMBER_MEMORY_REVIEW_INCOMPLETE');
    }
    if (!Array.isArray(commands) || !commands.length) throw fail('审核必须带可复跑命令', 'MEMBER_MEMORY_REVIEW_COMMANDS');
    for (const item of commands) {
      if (!item || typeof item.command !== 'string' || !item.command.trim() || item.exitCode !== 0) {
        throw fail('命令记录必须含 command 且 exitCode=0', 'MEMBER_MEMORY_REVIEW_COMMANDS');
      }
    }
    const cleanSummary = requireText(summary, 'summary', 1000);
    return serial(queueKey, async () => {
      const { pointer, record } = await loadCurrent(ownerId, entryId);
      if (pointer.revision !== revision) throw fail(`审核针对的修订已过期：当前 r${pointer.revision}`, 'MEMBER_MEMORY_REVISION_CONFLICT');
      if (!record.reviewReaders?.includes(actorId)) throw fail('作者尚未授权该审阅人', 'MEMBER_MEMORY_REVIEW_DENIED');
      for (const source of record.sources) await resolveSource(source);
      if (record.kind !== 'experience') throw fail('只有 experience 条目可以送审', 'MEMBER_MEMORY_REVIEW_KIND');
      const review = {
        schema: 'member-memory/review-v1',
        entryId,
        ownerId,
        revision,
        revisionHash: record.revisionHash,
        reviewerId: actorId,
        reviewedSummaryHash: record.proposedSummary ? digest(record.proposedSummary) : null,
        checks: Object.fromEntries(required.map((key) => [key, true])),
        commands: commands.map((item) => ({ command: item.command, exitCode: 0, evidence: item.evidence ?? null })),
        summary: cleanSummary,
        reviewedAt: now(),
      };
      await writeImmutable(path.join(entryRoot(ownerId, entryId), `review-r${revision}.json`), `${JSON.stringify(review, null, 2)}\n`);
      const next = {
        ...record,
        revision: record.revision + 1,
        status: 'reviewed',
        review,
        updatedAt: now(),
        updatedBy: actorId,
      };
      next.revisionHash = hashOf(next);
      await writeImmutable(path.join(entryRoot(ownerId, entryId), `rev-${next.revision}.json`), `${JSON.stringify(next, null, 2)}\n`);
      await writeAtomic(path.join(entryRoot(ownerId, entryId), 'current.json'), `${JSON.stringify({ revision: next.revision, revisionHash: next.revisionHash }, null, 2)}\n`);
      await journal({ op: 'review', actorId, ownerId, entryId, revision: next.revision, reviewedRevision: revision, reviewerId: actorId });
      return { entryId, revision: next.revision, status: 'reviewed', reviewerId: actorId, reviewRef: `review-r${revision}.json` };
    });
  }

  // 增长重构：全量扫描 → 生成节点与边 → 与上一版索引比较 → 旧索引留档（历史不被删）。
  async function rebuildIndex({ actorId, reason = 'manual' } = {}) {
    assertActor(actorId);
    return serial(queueKey, async () => {
      const at = now();
      const previousIndex = await readJson(indexPath);
      const nodes = [];
      const edges = [];
      const seenEdge = new Set();
      const ownerStats = [];
      const entries = [];

      for (const owner of registry.values()) {
        const ownerNodeId = `member:${digest(owner.id).slice(0, 20)}`;
        const dir = path.join(ownerRoot(owner.id), 'entries');
        const ids = await fs.readdir(dir).catch((error) => (error.code === 'ENOENT' ? [] : Promise.reject(error)));
        const own = [];
        for (const entryId of ids.sort()) {
          const { record } = await loadCurrent(owner.id, entryId);
          const revisions = (await fs.readdir(path.join(entryRoot(owner.id, entryId)))).filter((name) => /^rev-\d+\.json$/.test(name)).length;
          const entryNodeId = `exp:${digest(entryId).slice(0, 20)}`;
          own.push({ entryId, record, revisions, entryNodeId });
          entries.push({ entryId, ownerId: owner.id, record, entryNodeId });
        }
        nodes.push({
          id: ownerNodeId,
          type: 'member',
          ownerId: owner.id,
          displayName: owner.displayName,
          label: `${owner.displayName} ${owner.id}`,
          entryCount: own.length,
        });
        for (const item of own) {
          nodes.push({
            id: item.entryNodeId,
            type: 'entry',
            ownerId: owner.id,
            entryId: item.entryId,
            label: item.record.title,
            revision: item.record.revision,
            revisions: item.revisions,
            status: item.record.status,
            visibility: item.record.visibility,
          });
          const push = (from, to, type) => {
            const key = `${from}|${to}|${type}`;
            if (seenEdge.has(key)) return;
            seenEdge.add(key);
            edges.push({ from, to, type });
          };
          push(item.entryNodeId, ownerNodeId, 'owned-by');
          for (const target of item.record.relatesTo) {
            const to = target.startsWith('entry:') ? `exp:${digest(target.slice('entry:'.length)).slice(0, 20)}` : target;
            push(item.entryNodeId, to, 'relates-to');
          }
        }
        ownerStats.push({ ownerId: owner.id, nodeId: ownerNodeId, entryCount: own.length, revisions: own.reduce((sum, item) => sum + item.revisions, 0) });
      }

      // 派生关联：不同 owner 引用同一来源（sourceId+sha256）时建共享边；同 owner 内不重复建边。
      for (let left = 0; left < entries.length; left++) {
        for (let right = left + 1; right < entries.length; right++) {
          const a = entries[left];
          const b = entries[right];
          if (a.ownerId === b.ownerId) continue;
          const aKeys = new Set(a.record.sources.map((source) => `${source.sourceId}|${source.sha256}`));
          const shared = b.record.sources.find((source) => aKeys.has(`${source.sourceId}|${source.sha256}`));
          if (!shared) continue;
          const key = `${a.entryNodeId}|${b.entryNodeId}|shared-source`;
          if (seenEdge.has(key)) continue;
          seenEdge.add(key);
          edges.push({ from: a.entryNodeId, to: b.entryNodeId, type: 'shared-source', sourceId: shared.sourceId, sha256: shared.sha256 });
        }
      }

      const rebuildId = `rebuild_${digest(canonical({ at, previous: previousIndex?.rebuildId ?? null, nodeIds: nodes.map((node) => node.id).sort(), edges })).slice(0, 16)}`;
      const index = {
        schema: 'member-memory/index-v1',
        rebuildId,
        rebuiltAt: at,
        reason,
        nodes,
        edges,
        counts: {
          owners: registry.size,
          ownersWithEntries: ownerStats.filter((item) => item.entryCount > 0).length,
          entries: entries.length,
          revisions: ownerStats.reduce((sum, item) => sum + item.revisions, 0),
          shared: entries.filter((item) => item.record.visibility === 'shared').length,
          reviewed: entries.filter((item) => item.record.status === 'reviewed').length,
          nodes: nodes.length,
          edges: edges.length,
        },
      };
      const byType = {};
      for (const edge of edges) byType[edge.type] = (byType[edge.type] ?? 0) + 1;
      const relations = {
        schema: 'member-memory/relations-v1',
        rebuildId,
        rebuiltAt: at,
        edges,
        byType,
        adjacency: Object.fromEntries(nodes.map((node) => [node.id, edges.filter((edge) => edge.from === node.id).map((edge) => `${edge.type}:${edge.to}`)])),
      };

      if (previousIndex) {
        const snapshotDir = path.join(storeRoot, 'snapshots', rebuildId);
        await ensureDir(snapshotDir);
        await writeImmutable(path.join(snapshotDir, 'previous-index.json'), `${JSON.stringify(previousIndex, null, 2)}\n`);
        const previousRelations = await readJson(relationsPath);
        if (previousRelations) await writeImmutable(path.join(snapshotDir, 'previous-relations.json'), `${JSON.stringify(previousRelations, null, 2)}\n`);
      }

      await writeAtomic(indexPath, `${JSON.stringify(index, null, 2)}\n`);
      await writeAtomic(relationsPath, `${JSON.stringify(relations, null, 2)}\n`);

      const previousNodeIds = new Set((previousIndex?.nodes ?? []).map((node) => node.id));
      const previousEdges = new Set((previousIndex?.edges ?? []).map((edge) => `${edge.from}|${edge.to}|${edge.type}`));
      const changed = {
        addedNodes: nodes.map((node) => node.id).filter((id) => !previousNodeIds.has(id)),
        removedNodes: [...previousNodeIds].filter((id) => !nodes.some((node) => node.id === id)),
        addedEdges: edges.map((edge) => `${edge.from}|${edge.to}|${edge.type}`).filter((key) => !previousEdges.has(key)),
        removedEdges: [...previousEdges].filter((key) => !edges.some((edge) => `${edge.from}|${edge.to}|${edge.type}` === key)),
      };

      await journal({ op: 'rebuild', actorId, rebuildId, reason, counts: index.counts, addedNodes: changed.addedNodes.length, addedEdges: changed.addedEdges.length, removedEdges: changed.removedEdges.length });
      return { rebuildId, index, relations, changed, snapshot: previousIndex ? `snapshots/${rebuildId}` : null };
    });
  }

  async function requestReview({ actorId, entryId, revision, reviewerId, summary = null } = {}) {
    const proposedSummary = summary === null ? null : requireText(summary, 'summary', 2000);
    const ownerId = await findOwnerOf(entryId); assertSelf(actorId, ownerId); assertActor(reviewerId);
    if (reviewerId === ownerId) throw fail('作者不能自审', 'MEMBER_MEMORY_SELF_REVIEW');
    return serial(queueKey, async () => {
      const { record } = await loadCurrent(ownerId, entryId);
      if (record.revision !== revision) throw fail('送审修订冲突', 'MEMBER_MEMORY_REVISION_CONFLICT');
      if (record.status === 'reviewed') throw fail('已审阅版本不可重新送审', 'MEMBER_MEMORY_REVIEWED_LOCK');
      const next = { ...record, proposedSummary, revision: revision + 1, reviewReaders: [reviewerId], updatedAt: now() };
      next.revisionHash = hashOf(next);
      await writeImmutable(path.join(entryRoot(ownerId, entryId), 'rev-' + next.revision + '.json'), JSON.stringify(next) + '\n');
      await writeAtomic(path.join(entryRoot(ownerId, entryId), 'current.json'), JSON.stringify({revision: next.revision, revisionHash: next.revisionHash}) + '\n');
      await journal({op:'request-review', actorId, ownerId, entryId, reviewerId, revision: next.revision});
      return { entryId, revision: next.revision, reviewerId };
    });
  }

  async function publishEntry({ actorId, entryId, revision, readers, purpose, summary, expiresAt = null } = {}) {
    const publishedSummary = requireText(summary, 'summary', 2000);
    const summaryHash = digest(publishedSummary);
    const ownerId = await findOwnerOf(entryId); assertSelf(actorId, ownerId);
    const share = normalizeShare({ ownerId, readers, purpose, expiresAt });
    return serial(queueKey, async () => {
      const { record } = await loadCurrent(ownerId, entryId);
      if (record.revision !== revision) throw fail('发布修订冲突', 'MEMBER_MEMORY_REVISION_CONFLICT');
      if (record.status !== 'reviewed' || record.review?.reviewerId === ownerId) throw fail('先独立审阅再发布', 'MEMBER_MEMORY_UNREVIEWED');
      if (!record.proposedSummary || summaryHash !== record.review?.reviewedSummaryHash || publishedSummary !== record.proposedSummary) throw fail('发布摘要与已审阅摘要不一致', 'MEMBER_MEMORY_SUMMARY_NOT_REVIEWED');
      for (const source of record.sources) await resolveSource(source);
      const next = { ...record, ...share, reviewReaders: [], publishedSummary, summaryHash, revision: revision + 1, visibility: 'shared', published: true, publishedAt: now(), updatedAt: now() };
      next.revisionHash = hashOf(next);
      await writeImmutable(path.join(entryRoot(ownerId, entryId), 'rev-' + next.revision + '.json'), JSON.stringify(next) + '\n');
      await writeAtomic(path.join(entryRoot(ownerId, entryId), 'current.json'), JSON.stringify({revision: next.revision, revisionHash: next.revisionHash}) + '\n');
      await journal({ op: 'publish', actorId, ownerId, entryId, revision: next.revision });
      return { entryId, revision: next.revision, published: true };
    });
  }

  async function status() {
    const index = await readJson(indexPath);
    const ownerStats = [];
    for (const owner of registry.values()) {
      const ids = await fs.readdir(path.join(ownerRoot(owner.id), 'entries')).catch((error) => (error.code === 'ENOENT' ? [] : Promise.reject(error)));
      let revisionCount = 0;
      let shared = 0;
      let reviewed = 0;
      let lastAt = null;
      for (const entryId of ids) {
        const { record } = await loadCurrent(owner.id, entryId);
        const revisions = (await fs.readdir(path.join(entryRoot(owner.id, entryId)))).filter((name) => /^rev-\d+\.json$/.test(name)).length;
        revisionCount += revisions;
        if (record.visibility === 'shared') shared += 1;
        if (record.status === 'reviewed') reviewed += 1;
        if (!lastAt || record.updatedAt > lastAt) lastAt = record.updatedAt;
      }
      ownerStats.push({
        ownerId: owner.id,
        displayName: owner.displayName,
        nodeId: `member:${digest(owner.id).slice(0, 20)}`,
        entryCount: ids.length,
        revisions: revisionCount,
        shared,
        reviewed,
        lastAt,
        latest: ids.length ? (await listOwn({ actorId: owner.id, ownerId: owner.id })).slice(-3).map((item) => ({ entryId: item.entryId, title: item.title, revision: item.revision })) : [],
      });
    }
    const journalText = await fs.readFile(journalPath, 'utf8').catch((error) => (error.code === 'ENOENT' ? '' : Promise.reject(error)));
    const snapshots = await fs.readdir(path.join(storeRoot, 'snapshots')).catch((error) => (error.code === 'ENOENT' ? [] : Promise.reject(error)));
    return {
      schema: STORE_SCHEMA,
      root: storeRoot,
      teamId: (await readJson(metaPath))?.teamId ?? 'UNKNOWN',
      owners: ownerStats,
      totals: {
        ownersWithEntries: ownerStats.filter((item) => item.entryCount > 0).length,
        entries: ownerStats.reduce((sum, item) => sum + item.entryCount, 0),
        revisions: ownerStats.reduce((sum, item) => sum + item.revisions, 0),
        shared: ownerStats.reduce((sum, item) => sum + item.shared, 0),
        reviewed: ownerStats.reduce((sum, item) => sum + item.reviewed, 0),
        edges: index?.counts?.edges ?? 0,
        nodes: index?.counts?.nodes ?? 0,
      },
      index: index ? { rebuildId: index.rebuildId, rebuiltAt: index.rebuiltAt } : null,
      snapshots: snapshots.length,
      journalLines: journalText ? journalText.trim().split('\n').filter(Boolean).length : 0,
      limits: LIMITS,
    };
  }

  async function verifySources({ actorId, ownerId } = {}) {
    assertSelf(actorId, ownerId);
    const ids = await fs.readdir(path.join(ownerRoot(ownerId), 'entries')).catch((error) => (error.code === 'ENOENT' ? [] : Promise.reject(error)));
    const checks = [];
    for (const entryId of ids) {
      const { record } = await loadCurrent(ownerId, entryId);
      for (const source of record.sources) {
        let bytes;
        try {
          bytes = await fs.readFile(source.path);
        } catch (error) {
          checks.push({ entryId, sourceId: source.sourceId, status: 'failed', problem: `不可读：${error.code ?? error.message}` });
          continue;
        }
        const text = bytes.toString('utf8');
        const ok = digest(bytes) === source.sha256 && text.slice(source.start, source.end) === source.quote;
        checks.push({ entryId, sourceId: source.sourceId, status: ok ? 'passed' : 'failed', problem: ok ? null : '来源已变更或区间失效' });
      }
    }
    const failures = checks.filter((check) => check.status === 'failed');
    return { ownerId, ok: failures.length === 0, checks, failures };
  }

  async function init({ teamId = 'UNKNOWN' } = {}) {
    await ensureDir(storeRoot);
    const meta = await readJson(metaPath);
    if (!meta) {
      await writeAtomic(metaPath, `${JSON.stringify({ schema: STORE_SCHEMA, teamId, createdAt: now(), ownerIds: [...registry.keys()] }, null, 2)}\n`);
    }
    return { root: storeRoot, meta: (await readJson(metaPath)) ?? null };
  }

  return { root: storeRoot, init, addEntry, reviseEntry, shareEntry, requestReview, publishEntry, readEntry, listOwn, listSharedTo, listPublished, reviewEntry, rebuildIndex, status, verifySources };
}
