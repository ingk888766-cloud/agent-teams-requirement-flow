import { mkdir, readFile, writeFile, rename, readdir } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { hash } from './source.js';
export function createProjectionHistory(root) {
  const queue = new Map();
  return async (viewer, projection) => {
    const key = hash(viewer?.actorId ?? 'browser-approved-summary');
    const previous = queue.get(key) ?? Promise.resolve();
    const operation = previous.catch(() => {}).then(async () => {
      const directory = path.join(root, key);
      await mkdir(directory, { recursive: true });
      const currentPath = path.join(directory, 'current.json');
      let current = null;
      try { current = JSON.parse(await readFile(currentPath, 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
      if (current?.revision !== projection.revision) {
        const record = { schema: 'company/graph-revision-v1', id: `graph:${projection.revision}`, revision: projection.revision, at: projection.observedAt, action: 'graph-reconstructed', previousRevision: current?.revision ?? null, nodeIds: projection.nodes.map(node => node.id), edgeIds: projection.edges.map(edge => edge.id), sourceHash: projection.source.sha256 };
        const destination = path.join(directory, `${Date.now()}-${randomUUID()}.json`);
        await writeFile(destination, JSON.stringify(record) + '\n', { flag: 'wx' });
        const temp = `${currentPath}.${randomUUID()}.tmp`;
        await writeFile(temp, JSON.stringify({ revision: record.revision, at: record.at }) + '\n', { flag: 'wx' });
        await rename(temp, currentPath);
      }
      const files = (await readdir(directory)).filter(name => /^\d+-.*\.json$/.test(name)).sort();
      const records = [];
      for (const file of files.slice(-32)) records.push(JSON.parse(await readFile(path.join(directory, file), 'utf8')));
      return { records, truncated: files.length > records.length, total: files.length };
    });
    queue.set(key, operation);
    return operation.finally(() => { if (queue.get(key) === operation) queue.delete(key); });
  };
}
