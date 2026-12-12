/**
 * /api/assets/multipart — large uploads, in parts.
 *
 * WHY THIS ROUTE EXISTS. A Worker request body has a hard ceiling (100 MB on the
 * free plan), so a video cannot be POSTed whole through the single-request
 * route. R2's multipart API has no such ceiling, and the Workers R2 binding
 * exposes it directly — which is why this needs no S3 keys and no presigned-URL
 * service, unlike the usual workaround.
 *
 * THE FLOW
 *   POST   /api/assets/multipart            -> { uploadId, key }   (begin)
 *   PUT    /api/assets/multipart?uploadId&partNumber=2  (each part, raw body)
 *   POST   /api/assets/multipart/complete    (assemble)
 *   DELETE /api/assets/multipart            (abandon, optional)
 */

import type { Env } from '../../_shared/json';
import { audit, can, currentUser, json, preflight } from '../../_shared/json';

const MINIMUM_ROLE = 'curator' as const;
/** Generous, because a Worker's own ceiling is what forces multipart anyway. */
const MAX_PARTS = 10000;
const MAX_PART_BYTES = 45 * 1024 * 1024;

function safeSegment(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

async function curator(request: Request, env: Env) {
  const session = await currentUser(request, env);
  if (!session) return { error: json({ ok: false, error: 'Sign in required.' }, 401) };
  if (!can(session.role, MINIMUM_ROLE)) {
    return { error: json({ ok: false, error: 'A curator account is required to upload.' }, 403) };
  }
  return { session };
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const auth = await curator(request, env);
  if (auth.error) return auth.error;
  if (!env.BUCKET) return json({ ok: false, error: 'No BUCKET binding in this environment.' }, 500);

  const url = new URL(request.url);

  const folder = safeSegment(request.headers.get('x-asset-folder') || 'uploads') || 'uploads';
  const name = safeSegment(request.headers.get('x-asset-name') || '');
  if (!name) return json({ ok: false, error: 'A filename is required (x-asset-name).' }, 400);

  const contentType = request.headers.get('content-type') || 'application/octet-stream';
  const key = `${folder}/${name}`;

  try {
    // /complete finishes an existing upload; a bare POST begins one.
    if (url.pathname.endsWith('/complete')) {
      const uploadId = url.searchParams.get('uploadId');
      if (!uploadId) return json({ ok: false, error: 'uploadId is required.' }, 400);

      // Parts are sent as a JSON body: [{ partNumber, etag }, ...]
      const parts = ((await request.json()) as { partNumber: number; etag: string }[]).map((p) => ({
        partNumber: Number(p.partNumber),
        etag: String(p.etag),
      }));
      if (parts.length === 0) return json({ ok: false, error: 'No parts supplied.' }, 400);
      if (parts.length > MAX_PARTS) return json({ ok: false, error: 'Too many parts.' }, 413);

      const multipart = env.BUCKET.resumeMultipartUpload(key, uploadId);
      const object = await multipart.complete(parts);

      await audit(env, auth.session!.email, 'asset.upload.multipart', key, { parts: parts.length });
      return json({
        ok: true,
        key,
        url: `/api/assets/${key}`,
        etag: object?.etag ?? null,
        parts: parts.length,
      });
    }

    const multipart = await env.BUCKET.createMultipartUpload(key, {
      httpMetadata: { contentType },
      customMetadata: { uploadedBy: auth.session!.email, uploadedAt: new Date().toISOString() },
    });

    return json({
      ok: true,
      uploadId: multipart.uploadId,
      key,
      url: `/api/assets/${key}`,
      maxPartBytes: MAX_PART_BYTES,
    });
  } catch (err) {
    return json({ ok: false, error: `Multipart failed: ${(err as Error).message}` }, 500);
  }
};

/** One part. The body is the part's bytes; the etag comes back for /complete. */
export const onRequestPut: PagesFunction<Env> = async ({ request, env }) => {
  const auth = await curator(request, env);
  if (auth.error) return auth.error;
  if (!env.BUCKET) return json({ ok: false, error: 'No BUCKET binding in this environment.' }, 500);

  const url = new URL(request.url);

  const uploadId = url.searchParams.get('uploadId');
  const partNumber = Number(url.searchParams.get('partNumber') || '0');
  if (!uploadId || partNumber < 1 || partNumber > MAX_PARTS) {
    return json({ ok: false, error: 'uploadId and a partNumber of 1..10000 are required.' }, 400);
  }

  try {
    const body = await request.arrayBuffer();
    if (body.byteLength > MAX_PART_BYTES) {
      return json({ ok: false, error: 'Part exceeds the per-part ceiling.' }, 413);
    }
    const multipart = env.BUCKET.resumeMultipartUpload(`${url.searchParams.get('key') || ''}`, uploadId);
    const part = await multipart.uploadPart(partNumber, body);
    return json({ ok: true, partNumber, etag: part.etag, bytes: body.byteLength });
  } catch (err) {
    return json({ ok: false, error: `Part failed: ${(err as Error).message}` }, 500);
  }
};

export const onRequestOptions: PagesFunction<Env> = async () => preflight();