/**
 * Embedding provider resolution.
 *
 * Primary: Cloudflare Workers AI bge-small-en-v1.5, 384 dimensions — the model
 * the Vectorize index was seeded with.
 *
 * Fallback: NVIDIA NIM embeddings, selected with NVIDIA_API_KEY in the
 * environment. It exists because Workers AI's free tier is a quota, and a
 * library that cannot search at 3am because a quota reset failed is not a
 * library anyone can rely on.
 *
 * CORRECTED 2026-12-08, after a wrong diagnosis here cost real time. The
 * 2026-12-04 note said the key returns 404 for every embedding model and that
 * "the functions are not provisioned on that account". That is not what 404
 * meant, and it is not what was wrong:
 *
 *   nvidia/nv-embed-v1                 410 Gone — end of life 2026-08-25
 *   nvidia/nv-embedqa-e5-v5            410 Gone — end of life 2026-08-25
 *   nvidia/llama-3.2-nv-embedqa-1b-v2  410 Gone — end of life 2026-05-18
 *   nvidia/nemotron-3-embed-1b         410 Gone — end of life 2026-11-23
 *   nvidia/snowflake-arctic-embed-l    404     — genuinely not provisioned
 *
 * The key and this endpoint are fine. Every model on the old nv-embed family
 * reached end of life, so 410 (Gone) was read as 404 (absent) and the whole
 * capability was written off. Probe the endpoint again before believing this
 * field's verdict — `node scripts/test-nvidia-embeddings.mjs`.
 *
 * The live family is nemotron-3.5, verified 200 OK on 2026-12-08:
 *
 *   nvidia/nemotron-3.5-embed-1b       2048-dim   1.2 s
 *   nvidia/nemotron-3.5-embed-8b       4096-dim   0.3 s
 *
 * Adopting either means re-indexing 11,429 vectors and changing
 * EMBED_DIMENSION, so it is a deliberate decision, not a swap. Note that
 * NVIDIA_MODEL below is the retired nv-embed-v1 and must change with any
 * adoption — leaving it would fail on first use, which is what a guard like
 * assertWidth is for.
 *
 * THE INDEX DIMENSION IS FIXED AT 384. A provider whose vectors are not 384
 * wide cannot be used here: vectors from models of different widths cannot be
 * compared in cosine space, and silently truncating or padding them would
 * produce scores that look plausible and are meaningless.
 */

export const EMBED_DIMENSION = 384;

/** The model the index was seeded with. Do not change without re-indexing. */
export const PRIMARY_MODEL = '@cf/baai/bge-small-en-v1.5';

export interface EmbedResult {
  vectors: number[][];
  provider: 'workers-ai' | 'nvidia';
  model: string;
}

export class EmbeddingUnavailable extends Error {}

/** Does a provider's output actually have the width our index requires? */
function assertWidth(vectors: number[][], provider: string, model: string) {
  for (const v of vectors) {
    if (!Array.isArray(v) || v.length !== EMBED_DIMENSION) {
      throw new EmbeddingUnavailable(
        `${provider} model ${model} returned ${v?.length ?? 0}-dimension vectors; ` +
          `the index requires exactly ${EMBED_DIMENSION}. Not using this provider.`,
      );
    }
  }
}

/**
 * Embed texts with Workers AI. `env` is the Pages Function environment.
 */
export async function embedWithWorkersAI(env: EmbedEnv, texts: string[]): Promise<number[][]> {
  if (!env.AI) throw new EmbeddingUnavailable('The Workers AI binding is not available.');
  const out = (await env.AI.run(PRIMARY_MODEL, { text: texts })) as { data?: number[][] };
  const vectors = out?.data || [];
  assertWidth(vectors, 'Workers AI', PRIMARY_MODEL);
  return vectors;
}

/**
 * Embed texts with NVIDIA NIM, over its OpenAI-compatible embeddings endpoint.
 * Fails loudly on any non-2xx so a bad key cannot be mistaken for a bad query.
 */
export async function embedWithNvidia(apiKey: string, texts: string[]): Promise<number[][]> {
  const res = await fetch('https://integrate.api.nvidia.com/v1/embeddings', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: NVIDIA_MODEL,
      input: texts,
      input_type: 'passage',
      encoding_format: 'float',
    }),
  });

  if (!res.ok) {
    throw new EmbeddingUnavailable(`NVIDIA embeddings returned HTTP ${res.status}.`);
  }

  const body = (await res.json()) as { data?: { embedding: number[]; index?: number }[] };
  const vectors = (body.data || []).slice().sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).map((d) => d.embedding);
  assertWidth(vectors, 'NVIDIA', NVIDIA_MODEL);
  return vectors;
}

/**
 * Must be a 384-dimension model, or assertWidth rejects it on first use and the
 * caller falls back to keyword search rather than storing incomparable vectors.
 */
const NVIDIA_MODEL = 'nvidia/nv-embed-v1';

/** Resolve the active provider: Workers AI first, NVIDIA only if asked for. */
export interface EmbedEnv {
  AI?: Ai;
  NVIDIA_API_KEY?: string;
}

export async function embed(env: EmbedEnv, texts: string[]): Promise<EmbedResult> {
  try {
    return {
      vectors: await embedWithWorkersAI(env, texts),
      provider: 'workers-ai',
      model: PRIMARY_MODEL,
    };
  } catch (err) {
    const nvidiaKey = env.NVIDIA_API_KEY;
    if (nvidiaKey) {
      return { vectors: await embedWithNvidia(nvidiaKey, texts), provider: 'nvidia', model: NVIDIA_MODEL };
    }
    throw err;
  }
}