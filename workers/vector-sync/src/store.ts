/**
 * Vector store selection for the nightly re-indexer.
 *
 * Mirrors functions/_shared/vector.ts: Zilliz Cloud is primary (5 GB free tier,
 * no dimension ceiling), Cloudflare Vectorize is the fail-over. Both must be
 * seeded with the same embedding model, or the nightly job would write vectors
 * the site's queries cannot compare against.
 */

export const EMBED_DIMENSION = 384;
const INDEX_NAME = 'goal-semantic';

interface ZillizCfg {
  ZILLIZ_API_KEY?: string;
  ZILLIZ_HOST?: string;
  ZILLIZ_COLLECTION?: string;
}

export interface Store {
  readonly provider: 'zilliz' | 'vectorize';
  readonly indexName: string;
  /** `true` when writing here also serves the site's live queries. */
  readonly servesSearch: boolean;
  upsert(records: { id: string; values: number[]; metadata: Record<string, unknown> }[]): Promise<void>;
}

class Unavailable extends Error {}

/** FNV-1a 32-bit — must match zillizId() in functions/_shared/vector.ts. */
export function zillizId(key: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

async function zillizRequest(cfg: ZillizCfg, endpoint: string, body: unknown) {
  if (!cfg.ZILLIZ_API_KEY) throw new Unavailable('ZILLIZ_API_KEY is not set.');
  if (!cfg.ZILLIZ_HOST) throw new Unavailable('ZILLIZ_HOST is not set.');
  const host = cfg.ZILLIZ_HOST.replace(/\/+$/, '');
  const res = await fetch(`${host}${endpoint}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.ZILLIZ_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let payload: { code?: number; message?: string };
  try {
    payload = JSON.parse(text);
  } catch {
    throw new Unavailable(`Zilliz ${endpoint} → HTTP ${res.status} ${text.slice(0, 160)}`);
  }
  if (!res.ok || (typeof payload.code === 'number' && payload.code !== 0)) {
    throw new Unavailable(`Zilliz ${endpoint} → ${payload.message || 'failed'}`);
  }
  return payload;
}

function zillizStore(cfg: ZillizCfg): Store {
  const collection = cfg.ZILLIZ_COLLECTION || 'goal_semantic';
  return {
    provider: 'zilliz',
    indexName: collection,
    servesSearch: true,
    async upsert(records) {
      for (let i = 0; i < records.length; i += 1000) {
        const rows = records.slice(i, i + 1000).map((r) => ({
          id: zillizId(r.id),
          vector: r.values,
          // Everything else rides as a dynamic field; zkey is the join key.
          zkey: r.id,
          ...r.metadata,
        }));
        await zillizRequest(cfg, '/v2/vectordb/entities/upsert', { collectionName: collection, data: rows });
      }
    },
  };
}

function vectorizeStore(env: { VECTOR_INDEX?: VectorizeIndex }): Store {
  if (!env.VECTOR_INDEX) throw new Unavailable('The Vectorize binding is not available.');
  return {
    provider: 'vectorize',
    indexName: INDEX_NAME,
    // The site prefers Zilliz when ZILLIZ_API_KEY is present, so writing to
    // Vectorize does NOT keep the live search fresh. Flagged in the audit row.
    servesSearch: false,
    async upsert(records) {
      await env.VECTOR_INDEX!.upsert(records as { id: string; values: number[] }[]);
    },
  };
}

/** Zilliz when configured, Vectorize otherwise. */
export function store(env: ZillizCfg & { VECTOR_INDEX?: VectorizeIndex }): Store {
  if (env.ZILLIZ_API_KEY && env.ZILLIZ_HOST) return zillizStore(env);
  return vectorizeStore(env);
}
