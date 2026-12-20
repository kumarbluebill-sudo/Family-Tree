// Saves and serves shared family trees. Kept free of Netlify specifics so it can be tested locally.
// Each tree has a public id (for the view link) and a secret edit key that only the owner's phone keeps.
// Only a hash of the edit key is stored.

import { mergeTrees } from './merge.mjs';

const MAX_BYTES = 5_500_000; // Netlify functions accept about 6 MB per request
const ID_RE = /^[a-z0-9]{12}$/;

const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

function rand(n) {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(bytes, (b) => chars[b % 36]).join('');
}

async function sha(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
}

function isFamily(d) {
  return !!d && d.version === 1 && typeof d.people === 'object' && d.people !== null && typeof d.parents === 'object' && Array.isArray(d.spouses);
}

async function readBody(req) {
  const text = await req.text();
  if (text.length > MAX_BYTES) return { error: json(413, { error: 'too_big' }) };
  try {
    const body = JSON.parse(text);
    if (!isFamily(body.data)) return { error: json(400, { error: 'bad_tree' }) };
    const removed = Array.isArray(body.removed) ? body.removed.filter((x) => typeof x === 'string').slice(0, 500) : [];
    return { data: body.data, owner: String(body.owner || '').slice(0, 80), removed };
  } catch {
    return { error: json(400, { error: 'bad_json' }) };
  }
}

export async function handle(req, store) {
  const url = new URL(req.url);
  const m = url.pathname.match(/^\/api\/tree(?:\/([^/]+))?\/?$/);
  if (!m) return json(404, { error: 'not_found' });
  const id = m[1];
  if (id && !ID_RE.test(id)) return json(404, { error: 'not_found' });

  if (req.method === 'GET' && id) {
    const rec = await store.get(id, { type: 'json' });
    if (!rec) return json(404, { error: 'not_found' });
    return json(200, { data: rec.data, owner: rec.owner, updatedAt: rec.updatedAt });
  }

  if (req.method === 'POST' && !id) {
    const body = await readBody(req);
    if (body.error) return body.error;
    const newId = rand(12);
    const key = rand(28);
    const now = Date.now();
    await store.setJSON(newId, { data: body.data, owner: body.owner, keyHash: await sha(key), createdAt: now, updatedAt: now });
    return json(201, { id: newId, key });
  }

  if (req.method === 'DELETE' && id) {
    const key = req.headers.get('x-edit-key') || '';
    const rec = await store.get(id, { type: 'json' });
    if (!rec) return json(404, { error: 'not_found' });
    if (!key || (await sha(key)) !== rec.keyHash) return json(403, { error: 'wrong_key' });
    await store.delete(id);
    return json(200, { ok: true });
  }

  // a change from the owner (edit key) or from a relative who opened the link (contributor id)
  if (req.method === 'PUT' && id) {
    const key = req.headers.get('x-edit-key') || '';
    const by = req.headers.get('x-contributor') || '';
    const self = req.headers.get('x-self') || '';
    const body = await readBody(req);
    if (body.error) return body.error;
    for (let attempt = 0; attempt < 5; attempt++) {
      const got = store.getWithMetadata ? await store.getWithMetadata(id, { type: 'json' }) : { data: await store.get(id, { type: 'json' }) };
      const rec = got && got.data;
      if (!rec) return json(404, { error: 'not_found' });
      let owner = false;
      if (key) {
        if ((await sha(key)) !== rec.keyHash) return json(403, { error: 'wrong_key' });
        owner = true;
      } else if (!/^[a-z0-9]{16}$/.test(by)) return json(403, { error: 'no_contributor' });
      const data = mergeTrees(rec.data, body.data, { owner, by: owner ? undefined : by, self, removed: body.removed });
      const next = { ...rec, data, owner: owner ? body.owner || rec.owner : rec.owner, updatedAt: Date.now() };
      const res = await store.setJSON(id, next, got.etag ? { onlyIfMatch: got.etag } : undefined);
      if (!res || res.modified !== false) return json(200, { data, owner: next.owner, updatedAt: next.updatedAt });
      // someone else saved at the same moment: read again and merge on top of theirs
    }
    return json(409, { error: 'busy' });
  }

  return json(405, { error: 'method' });
}
