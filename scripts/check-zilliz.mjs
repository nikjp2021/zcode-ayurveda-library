/** Read a record's stored metadata straight out of Zilliz. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const zv = readFileSync('D:/Kimi/Zcode-SSG-library/Zlliz-Vector.env', 'utf8');
const key = /API\s*--\s*([0-9a-f]+)/.exec(zv)[1];
const host = 'https://in01-37185a2436ef50a.gcp-asia-southeast1.vectordb.zillizcloud.com';

const keys = process.argv.slice(2);
for (const k of keys) {
  const res = await fetch(host + '/v2/vectordb/entities/query', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      collectionName: 'goal_semantic',
      filter: 'zkey == "' + k + '"',
      outputFields: ['*'],
      limit: 1,
    }),
  });
  const j = await res.json();
  const r = (j.data || [])[0];
  if (!r) {
    console.log(k, '-> NOT FOUND');
    continue;
  }
  console.log(
    k.padEnd(11),
    'abstract=' + String(r.abstract || '').length,
    'b=' + String(r.b || '').length,
    't=' + String(r.t || '').slice(0, 44),
  );
}