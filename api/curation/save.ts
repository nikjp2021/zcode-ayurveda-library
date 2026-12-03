/**
 * Serverless function: persist curation edits back to the repository.
 *
 * This is the admin's write path. It commits the updated pins.json to GitHub,
 * which triggers a Vercel rebuild — Git is the data store, so no database is
 * needed and every change is versioned and attributable.
 *
 * Auth: a shared admin token in ADMIN_TOKEN. Without it the endpoint refuses.
 */

const GITHUB_API = 'https://api.github.com';

interface SaveBody {
  token?: string;
  pins?: unknown;
  message?: string;
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405);
  }

  const adminToken = process.env.ADMIN_TOKEN;
  if (!adminToken) {
    return json({ error: 'ADMIN_TOKEN is not configured on this project.' }, 500);
  }

  let body: SaveBody;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Invalid JSON body.' }, 400);
  }

  if (!body.token || body.token !== adminToken) {
    return json({ error: 'Unauthorized.' }, 401);
  }

  const token = process.env.GITHUB_TOKEN;
  const owner = process.env.GITHUB_OWNER;
  const repo = process.env.GITHUB_REPO;
  const branch = process.env.GITHUB_BRANCH || 'master';
  const path = 'prototype/zcode-library/src/data/pins.json';

  if (!token || !owner || !repo) {
    return json(
      { error: 'GitHub write-back is not configured (GITHUB_TOKEN / GITHUB_OWNER / GITHUB_REPO).' },
      500
    );
  }

  // Validate the curation shape before committing.
  const pins = body.pins as Record<string, unknown> | undefined;
  if (!pins || typeof pins !== 'object' || !Array.isArray(pins.carousel) || !Array.isArray(pins.pins)) {
    return json({ error: 'Invalid curation payload.' }, 400);
  }

  const payload = JSON.stringify({ ...pins, updatedAt: new Date().toISOString() }, null, 2) + '\n';

  try {
    // Current file SHA is required to update it.
    const current = await fetch(
      `${GITHUB_API}/repos/${owner}/${repo}/contents/${path}?ref=${branch}`,
      { headers: ghHeaders(token) }
    );

    let sha: string | undefined;
    if (current.ok) {
      sha = (await current.json()).sha;
    } else if (current.status !== 404) {
      const text = await current.text();
      return json({ error: `GitHub lookup failed: ${current.status} ${text.slice(0, 200)}` }, 502);
    }

    const commit = await fetch(`${GITHUB_API}/repos/${owner}/${repo}/contents/${path}`, {
      method: 'PUT',
      headers: ghHeaders(token),
      body: JSON.stringify({
        message: body.message || 'Update GOAL curation (admin)',
        content: base64(payload),
        branch,
        ...(sha ? { sha } : {}),
      }),
    });

    if (!commit.ok) {
      const text = await commit.text();
      return json({ error: `GitHub commit failed: ${commit.status} ${text.slice(0, 300)}` }, 502);
    }

    return json({ ok: true, committed: (await commit.json()).commit?.html_url });
  } catch (err) {
    return json({ error: `Unexpected failure: ${(err as Error).message}` }, 500);
  }
}

function ghHeaders(token: string) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'User-Agent': 'goal-admin',
  };
}

function base64(input: string) {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}