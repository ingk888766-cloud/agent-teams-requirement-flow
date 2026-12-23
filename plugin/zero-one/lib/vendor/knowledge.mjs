import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
export async function loadKnowledge({knowledgeFile, sourceBases = []}) {
  const cards = [], warnings = [];
  let doc;
  try { doc = JSON.parse(await fs.readFile(knowledgeFile, 'utf8')); }
  catch(error) { if (error.code === 'ENOENT') return {cards,warnings:[{code:'KNOWLEDGE_MISSING'}]}; throw error; }
  if (doc.schema !== 'member-memory/knowledge-v1' || !Array.isArray(doc.cards)) throw new Error('Invalid knowledge schema');
  for (const card of doc.cards) {
    try {
      const actual = await fs.realpath(card.source.path);
      if (sourceBases.length) {
        const roots = await Promise.all(sourceBases.map(base => fs.realpath(base)));
        if (!roots.some(root => { const rel = path.relative(root,actual); return rel === '' || (!rel.startsWith('..' + path.sep) && rel !== '..' && !path.isAbsolute(rel)); })) throw new Error('Knowledge source escapes authorized roots');
      }
      const bytes = await fs.readFile(actual);
      if (createHash('sha256').update(bytes).digest('hex') !== card.source.sha256 || !bytes.toString('utf8').includes(card.source.quote)) throw new Error('Knowledge source stale');
      cards.push(card);
    } catch(error) { warnings.push({ownerId:card.ownerId,scene:card.scene,code:error.code ?? 'KNOWLEDGE_STALE'}); }
  }
  return {cards,warnings};
}
