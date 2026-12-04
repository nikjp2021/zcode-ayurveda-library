/**
 * The generation layer: NVIDIA NIM.
 *
 * Embeddings and semantic search live on Cloudflare (Workers AI + Zilliz), seeded
 * with bge-small-en-v1.5 at 384 dims. The language model lives on NVIDIA.
 *
 * Verified live 2026-12-04, on a grounded RAG prompt over four real records:
 *
 *   nvidia/nemotron-3-ultra-550b-a55b   200 in 6.1 s, 259 tokens, correct [1] citation ✓
 *   z-ai/glm-5.3-flash                  200 in 14.1 s, 287 tokens, more hedged
 *   mistralai/mistral-large-4-1t-a52b   200 but 51 s for 72 tokens — the 1T reasoning
 *                                        model burns its budget on reasoning_tokens
 *                                        and is unusable at query time
 *
 * Not usable on this key: meta/llama-3.1-8b-instruct (410, retired), nvidia/nv-embed-v1
 * (410, retired), google/gemma-3-4b-it / nv-embedqa-mistral-7b-v2 / snowflake-arctic-embed-l
 * (404, not provisioned), moonshotai/kimi-k3.1-pro (503 queue, transient).
 *
 * NVIDIA embeddings DO work here — nemotron-3.5-embed-1b is 2048-dim in 1.2 s and
 * -8b is 4096-dim in 0.8 s. They are a genuine quality upgrade over bge-small, but
 * adopting them means re-indexing the whole collection, so that is a deliberate
 * decision rather than a swap made in passing.
 */

const ENDPOINT = 'https://integrate.api.nvidia.com/v1/chat/completions';

/**
 * Fastest correct answer of the models available on this key, by 8x, and it
 * answers directly rather than through a reasoning pass.
 */
export const NVIDIA_MODEL = 'nvidia/nemotron-3-ultra-550b-a55b';

export interface Message {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface NvidiaOptions {
  apiKey: string;
  model?: string;
  messages: Message[];
  temperature?: number;
  maxTokens?: number;
  /** Abort so a hung generation cannot hold a request open indefinitely. */
  timeoutMs?: number;
}

export class LlmUnavailable extends Error {}

/** Enough for a grounded answer with citations. Nemotron answers directly, so
 *  this is the answer length, not answer-plus-reasoning. */
const DEFAULT_MAX_TOKENS = 700;

/** Send a chat completion and return the text. Throws LlmUnavailable with the reason. */
export async function complete(opts: NvidiaOptions): Promise<string> {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${opts.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: opts.model || NVIDIA_MODEL,
      messages: opts.messages,
      temperature: opts.temperature ?? 0.2,
      max_tokens: opts.maxTokens ?? DEFAULT_MAX_TOKENS,
    }),
    signal: AbortSignal.timeout(opts.timeoutMs ?? 60_000),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    let reason = `HTTP ${res.status}`;
    try {
      const body = JSON.parse(detail);
      reason = body.detail || body.message || reason;
    } catch {
      if (detail) reason = `${reason} ${detail.slice(0, 160)}`;
    }
    throw new LlmUnavailable(`NVIDIA ${res.status}: ${reason}`);
  }

  const payload = (await res.json()) as {
    choices?: {
      finish_reason?: string;
      message?: { content?: string | null; reasoning_content?: string | null };
    }[];
  };
  const choice = payload.choices?.[0];
  const message = choice?.message;

  // This model reasons before it answers. With a small budget it spends every
  // token on reasoning and returns content: null with finish_reason "length",
  // so a short budget looks like a broken model rather than a small one. Read
  // either field, and say so when the budget was the problem.
  const text = message?.content || message?.reasoning_content || '';
  if (!text) {
    throw new LlmUnavailable(
      choice?.finish_reason === 'length'
        ? 'NVIDIA used the whole token budget on reasoning and produced no answer — raise maxTokens.'
        : 'NVIDIA returned an empty completion.',
    );
  }
  return text;
}

/** Is the generation layer configured and reachable? Used for a cheap health check. */
export async function available(apiKey?: string): Promise<boolean> {
  if (!apiKey) return false;
  try {
    await complete({ apiKey, messages: [{ role: 'user', content: 'OK' }], maxTokens: 1, timeoutMs: 15000 });
    return true;
  } catch {
    return false;
  }
}