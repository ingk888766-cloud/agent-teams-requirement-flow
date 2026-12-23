import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const plugin = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.resolve(plugin, '../member-memory');
const vendor = path.join(plugin, 'lib/vendor');
await mkdir(vendor, { recursive: true });
const sources = [];
for (const file of ['personas.mjs', 'store.mjs', 'roster.mjs', 'owners.json', 'knowledge.mjs', 'knowledge.json']) {
  const from = path.join(source, file), to = path.join(vendor, file);
  const bytes = await readFile(from);
  await copyFile(from, to);
  sources.push({ file, source: from, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
}
await writeFile(path.join(vendor, 'provenance.json'), JSON.stringify({ schema: 'company/vendor-provenance-v1', generatedAt: new Date().toISOString(), author: 'recovery-engineer; packaged unchanged by company-host-support', sources }, null, 2) + '\n');
console.log(JSON.stringify({ ok: true, vendor, sources }, null, 2));
