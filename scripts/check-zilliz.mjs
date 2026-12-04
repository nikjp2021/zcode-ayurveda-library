/** Read a record's stored metadata straight out of Zilliz. */
import { zillizConfig } from './zilliz-credentials.mjs';

const { apiKey: key, host, collection } = zillizConfig();

const keys = process.argv.slice(2);
for (const k of keys) {
  const res = await fetch(host + '/v2/vectordb/entities/query', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      collectionName: collection,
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