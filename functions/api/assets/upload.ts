/**
 * POST /api/assets/upload — put an object into R2 from the editing interface.
 *
 * AUTH IS NOT OPTIONAL. This route writes to the bucket every public image and
 * document is served from, so an anonymous caller could replace the logo or the
 * hero imagery. It requires a signed-in session, and it audits who uploaded
 * what — the same rule the curation routes follow.
 *
 * WHY THE ALLOW-LIST AND THE CEILING ARE HERE. Anything the collection might
 * legitimately need — images, PDFs, a CSV — passes. Anything else is refused
 * with a reason rather than silently stored, because a bucket that accepts
 * anything is a bucket that ends up holding source files nobody can account
 * for. The size ceiling exists because a Worker request body has a real limit,
 * and refusing early reads better than a truncated upload failing in the middle.
 */

import type { Env } from '../../_shared/json';
import { audit, can, currentUser, json, preflight } from '../../_shared/json';

/** A signed-in curator at least; a viewer cannot change what readers see. */
const MINIMUM_ROLE = 'curator' as const;

/** The largest single-request upload. Above this, use the multipart route. */
const MAX_UPLOAD_BYTES = 45 * 1024 * 1024;

/**
 * What may be stored. Grouped by what the object is, so the list can be read by
 * a curator deciding whether something is allowed rather than pattern-matched.
 */
const ALLOWED = [
  /^image\//, // png, jpeg, webp, gif, svg, avif
  /^application\/pdf$/,
  /^text\/plain$/,
  /^text\/csv$/,
  /^application\/json$/,
] as const;

function allowedType(contentType: string) {
  return ALLOWED.some((re) => re.test(contentType));
}

/** A filename that is safe as an R2 key segment and does not escape the folder. */
function safeSegment(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const session = await currentUser(request, env);
  if (!session) return json({ ok: false, error: 'Sign in required.' }, 401);
  if (!can(session.role, MINIMUM_ROLE)) {
    return json({ ok: false, error: 'A curator account is required to upload.' }, 403);
  }
  if (!env.BUCKET) {
    return json({ ok: false, error: 'No BUCKET binding in this environment.' }, 500);
  }

  const contentType = request.headers.get('content-type') || '';
  // The body is the file itself, not a form. It keeps the route to one read of
  // the stream and avoids a parser that would buffer the whole file in memory.
  if (!allowedType(contentType)) {
    return json(
      { ok: false, error: `Unsupported type "${contentType}". Allowed: images, PDF, plain text, CSV, JSON.` },
      415,
    );
  }

  const declared = Number(request.headers.get('content-length') || '0');
  if (declared > MAX_UPLOAD_BYTES) {
    return json(
      {
        ok: false,
        error: `That file is ${declared} bytes; the single-request ceiling is ${MAX_UPLOAD_BYTES}. Use the multipart route.`,
      },
      413,
    );
  }

  // The filename arrives as a header rather than a form field for the same
  // reason the body is raw: it keeps the route to a single streamed read.
  const folder = safeSegment(request.headers.get('x-asset-folder') || 'uploads') || 'uploads';
  const name = safeSegment(request.headers.get('x-asset-name') || '');
  if (!name) return json({ ok: false, error: 'A filename is required (x-asset-name).' }, 400);

  const key = `${folder}/${name}`;

  try {
    const body = await request.arrayBuffer();
    if (body.byteLength > MAX_UPLOAD_BYTES) {
      return json({ ok: false, error: 'File exceeds the single-request ceiling.' }, 413);
    }

    const object = await env.BUCKET.put(key, body, {
      httpMetadata: { contentType },
      // The editor is the only place these come from, and a custom entry keeps
      // the uploader's own metadata readable without a second lookup.
      customMetadata: { uploadedBy: session.email, uploadedAt: new Date().toISOString() },
    });

    // Audit never throws — a failed audit row must not cost the reader their
    // upload, and it must not be the reason a write appears to have failed.
    await audit(env, session.email, 'asset.upload', key, {
      bytes: body.byteLength,
      contentType,
    });

    return json({
      ok: true,
      key,
      url: `/api/assets/${key}`,
      bytes: body.byteLength,
      contentType,
      etag: object?.etag ?? null,
    });
  } catch (err) {
    return json({ ok: false, error: `Upload failed: ${(err as Error).message}` }, 500);
  }
};

export const onRequestOptions: PagesFunction<Env> = async () => preflight();