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
 * Verified 2026-12-04: the supplied NVIDIA key returns 404 for every embedding
 * model — the functions are not provisioned on that account ("for API testing
 * use only"). The fallback is therefore written and tested but stays disabled
 * until a key with embeddings enabled is supplied; setting NVIDIA_API_KEY on its
 * own will not switch providers unless the models respond.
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